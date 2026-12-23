import { Op } from 'sequelize';
import models from '../../../shared/infrastructure/database/sequelize/models';
import { Money } from '../../../shared/domain/Money';
import { socketService } from '../../../shared/infrastructure/services/SocketService';
import { envelopeRepo } from '../../envelopes/repos/implementation';
import { groupsRepo } from '../../groups/repos/implementation';
import { createNotificationUseCase } from '../../notifications/use-cases/create';
import { userRepo } from '../../users/repos/implementation';
import { TransactionsStatus } from '../domain';
import {
  TransactionsDTO,
  TransactionSplitInfoDTO,
  TransactionSplitInputDTO,
  TransactionSplitParticipantDTO,
} from '../dtos';
import { transactionRepo } from '../repos/implementation';
import { createUseCase as createTransactionUseCase } from '../use-cases/create';

const OTHERS_NAMES = new Set([
  'envelope.others',
  'outros',
  'others',
  'otros',
  'other',
]);

export interface CreateBillSplitsParams {
  ownerUserId: string;
  ownerEnvelopeId: string;
  ownerTransactionId: string;
  description: string;
  totalAmount: number;
  date: Date;
  referenceYear: number;
  referenceMonth: number;
  splits: TransactionSplitInputDTO[];
}

export class BillSplitService {
  private get splitModel(): any {
    return models.TransactionSplits;
  }

  async validateSplits(
    ownerUserId: string,
    totalAmount: number,
    splits: TransactionSplitInputDTO[]
  ): Promise<string | null> {
    if (!Array.isArray(splits) || splits.length === 0) return null;

    let sumSplits = 0;
    const seenParticipants = new Set<string>();

    for (const split of splits) {
      const normalized = Money.round(Number(split.amount));
      if (Number.isNaN(normalized) || Money.toCents(normalized) <= 0) {
        return 'errors.bill_split.invalid_amount';
      }
      if (!split.groupId || !split.participantUserId) {
        return 'errors.bill_split.invalid_participant';
      }
      if (split.participantUserId === ownerUserId) {
        return 'errors.bill_split.cannot_split_with_self';
      }
      if (seenParticipants.has(split.participantUserId)) {
        return 'errors.bill_split.duplicate_participant';
      }
      seenParticipants.add(split.participantUserId);

      const [ownerMember, participantMember] = await Promise.all([
        groupsRepo.getMember(split.groupId, ownerUserId),
        groupsRepo.getMember(split.groupId, split.participantUserId),
      ]);

      if (!ownerMember || ownerMember.status !== 'accepted') {
        return 'errors.groups.not_a_member';
      }
      if (!participantMember || participantMember.status !== 'accepted') {
        return 'errors.bill_split.participant_not_member';
      }

      sumSplits = Money.add(sumSplits, normalized);
    }

    if (Money.compare(sumSplits, Money.round(totalAmount)) > 0) {
      return 'errors.bill_split.exceeds_total';
    }

    return null;
  }

  private async findMatchingEnvelopeForParticipant(
    participantUserId: string,
    ownerEnvelopeName: string
  ): Promise<{ id: string; name: string } | null> {
    const envelopes = await envelopeRepo.getAll(participantUserId);
    const nonLegacy = envelopes.filter((env) => {
      const n = (env.name?.value || '').toLowerCase().trim();
      return n !== 'debts' && n !== 'goals';
    });

    if (nonLegacy.length === 0) {
      return envelopes.length > 0
        ? { id: envelopes[0].id.toString(), name: envelopes[0].name.value }
        : null;
    }

    const normalizedTarget = ownerEnvelopeName.toLowerCase().trim();

    // 1. Exact case-insensitive match by envelope name
    const exactMatch = nonLegacy.find(
      (env) => (env.name?.value || '').toLowerCase().trim() === normalizedTarget
    );
    if (exactMatch) {
      return { id: exactMatch.id.toString(), name: exactMatch.name.value };
    }

    // 2. Fallback to "Outros" / "Others" / "Otros"
    const othersMatch = nonLegacy.find((env) =>
      OTHERS_NAMES.has((env.name?.value || '').toLowerCase().trim())
    );
    if (othersMatch) {
      return { id: othersMatch.id.toString(), name: othersMatch.name.value };
    }

    // 3. Fallback to first regular envelope
    return { id: nonLegacy[0].id.toString(), name: nonLegacy[0].name.value };
  }

  async createSplitsForTransaction(params: CreateBillSplitsParams): Promise<void> {
    const {
      ownerUserId,
      ownerEnvelopeId,
      ownerTransactionId,
      description,
      date,
      referenceYear,
      referenceMonth,
      splits,
    } = params;

    if (!splits || splits.length === 0) return;

    const [ownerUser, ownerEnvelope] = await Promise.all([
      userRepo.getUserByUserId(ownerUserId),
      envelopeRepo.getById(ownerEnvelopeId, ownerUserId),
    ]);

    const ownerName = ownerUser?.name?.value || '';
    const ownerEnvelopeName = ownerEnvelope?.name?.value || '';

    for (const split of splits) {
      const participantEnvelope = await this.findMatchingEnvelopeForParticipant(
        split.participantUserId,
        ownerEnvelopeName
      );
      if (!participantEnvelope) continue;

      const splitAmount = Money.round(Number(split.amount));
      const splitPercentage =
        split.percentage != null && !Number.isNaN(Number(split.percentage))
          ? Money.roundPercentage(Number(split.percentage))
          : null;

      // Ensure the participant's envelope exists in envelopes_amounts for this month
      // so the envelope is visible in their monthly Envelopes view immediately.
      await envelopeRepo.adjustAmount(
        participantEnvelope.id,
        0,
        referenceYear,
        referenceMonth
      );

      const participantTxResult = await createTransactionUseCase.execute({
        userId: split.participantUserId,
        envelopeId: participantEnvelope.id,
        description,
        amount: splitAmount,
        date,
        referenceYear,
        referenceMonth,
        type: 'Debit',
        status: 'transaction.status.pending',
        paymentMethod: 'envelope.transaction.payment_method.Pix',
        isTranslatable: false,
      });

      if (participantTxResult.isLeft()) {
        console.error(
          '[BillSplitService] Failed to create participant transaction:',
          participantTxResult.value
        );
        continue;
      }

      const participantTx = participantTxResult.value.getValue();

      await this.splitModel.create({
        group_id: split.groupId,
        owner_user_id: ownerUserId,
        owner_envelope_id: ownerEnvelopeId,
        owner_transaction_id: ownerTransactionId,
        participant_user_id: split.participantUserId,
        participant_envelope_id: participantEnvelope.id,
        participant_transaction_id: participantTx.id.toString(),
        amount: splitAmount,
        percentage: splitPercentage,
        status: 'pending',
      });

      await createNotificationUseCase.execute({
        userId: split.participantUserId,
        type: 'bill_split_received',
        title: 'groups.notifications.bill_split_received_title',
        message: `${ownerName}|${description}|${splitAmount.toFixed(2)}|${participantEnvelope.name}`,
        metadata: {
          groupId: split.groupId,
          ownerUserId,
          ownerName,
          description,
          amount: splitAmount,
          percentage: splitPercentage,
          year: referenceYear,
          month: referenceMonth,
          envelopeId: participantEnvelope.id,
          transactionId: participantTx.id.toString(),
        },
      });

      socketService.emitToUser(split.participantUserId, 'sync:invalidate', {
        resource: 'transactions',
        method: 'POST',
        keys: [
          ['transactions'],
          ['envelopes'],
          ['group-splits'],
          ['notifications'],
          ['notifications-unread-count'],
          ['graph-analytics-current-envelopes'],
          ['graph-analytics-envelopes-month-overview'],
          ['graph-analytics-envelopes-by-year'],
        ],
        timestamp: Date.now(),
      });
    }
  }

  async handleParticipantTransactionStatusChange(
    participantTransactionId: string,
    newStatus: TransactionsStatus
  ): Promise<void> {
    if (!this.splitModel) return;

    const split = await this.splitModel.findOne({
      where: { participant_transaction_id: participantTransactionId },
    });

    if (!split) return;

    const isBecomingPaid = newStatus === 'transaction.status.completed';

    if (isBecomingPaid && split.status !== 'paid') {
      const [participantUser, ownerTxRow, participantTxRow] = await Promise.all([
        userRepo.getUserByUserId(split.participant_user_id),
        models.Transactions.findByPk(split.owner_transaction_id, { raw: true }),
        models.Transactions.findByPk(participantTransactionId, { raw: true }),
      ]);

      const participantName = participantUser?.name?.value || '';
      const baseDescription =
        ownerTxRow?.description || participantTxRow?.description || 'Bill split';
      const refYear =
        ownerTxRow?.reference_year ??
        participantTxRow?.reference_year ??
        new Date().getFullYear();
      const refMonth =
        ownerTxRow?.reference_month ??
        participantTxRow?.reference_month ??
        new Date().getMonth() + 1;
      const splitAmount = Money.round(Number(split.amount));

      const maxDay = new Date(refYear, refMonth, 0).getDate();
      const day = Math.min(new Date().getDate(), maxDay);
      const settlementDate = new Date(refYear, refMonth - 1, day);

      const creditDescription = participantName
        ? `${baseDescription} (${participantName})`
        : baseDescription;

      const creditTxResult = await createTransactionUseCase.execute({
        userId: split.owner_user_id,
        envelopeId: split.owner_envelope_id,
        description: creditDescription,
        amount: splitAmount,
        date: settlementDate,
        referenceYear: refYear,
        referenceMonth: refMonth,
        type: 'Credit',
        status: 'transaction.status.completed',
        paymentMethod: 'envelope.transaction.payment_method.BankTransfer',
        isTranslatable: false,
      });

      if (creditTxResult.isLeft()) {
        console.error(
          '[BillSplitService] Failed to create settlement credit:',
          creditTxResult.value
        );
        return;
      }

      const settlementTx = creditTxResult.value.getValue();

      await split.update({
        status: 'paid',
        paid_at: new Date(),
        settlement_transaction_id: settlementTx.id.toString(),
      });

      await createNotificationUseCase.execute({
        userId: split.owner_user_id,
        type: 'bill_split_paid',
        title: 'groups.notifications.bill_split_paid_title',
        message: `${participantName}|${baseDescription}|${splitAmount.toFixed(2)}`,
        metadata: {
          groupId: split.group_id,
          participantUserId: split.participant_user_id,
          participantName,
          description: baseDescription,
          amount: splitAmount,
          year: refYear,
          month: refMonth,
          envelopeId: split.owner_envelope_id,
          settlementTransactionId: settlementTx.id.toString(),
        },
      });

      socketService.emitToUser(split.owner_user_id, 'sync:invalidate', {
        resource: 'transactions',
        method: 'POST',
        keys: [
          ['transactions'],
          ['envelopes'],
          ['group-splits'],
          ['notifications'],
          ['notifications-unread-count'],
          ['graph-analytics-current-envelopes'],
          ['graph-analytics-envelopes-month-overview'],
          ['graph-analytics-envelopes-by-year'],
        ],
        timestamp: Date.now(),
      });
    } else if (!isBecomingPaid && split.status === 'paid') {
      await this.revertSettlement(split);
    }
  }

  private async revertSettlement(split: any): Promise<void> {
    const settlementId = split.settlement_transaction_id;

    await split.update({
      status: 'pending',
      paid_at: null,
      settlement_transaction_id: null,
    });

    if (settlementId) {
      const settlementRow = await models.Transactions.findByPk(
        settlementId,
        { raw: true }
      );
      if (settlementRow) {
        const refYear =
          settlementRow.reference_year ?? new Date(settlementRow.date).getFullYear();
        const refMonth =
          settlementRow.reference_month ?? new Date(settlementRow.date).getMonth() + 1;
        const amount = Money.round(Number(settlementRow.amount));
        if (settlementRow.status === 'transaction.status.completed' && amount > 0) {
          await envelopeRepo.adjustAmount(
            settlementRow.envelope_id,
            -amount,
            refYear,
            refMonth
          );
        }
        await transactionRepo.delete(settlementRow.id);
      }
    }

    socketService.emitToUser(split.owner_user_id, 'sync:invalidate', {
      resource: 'transactions',
      method: 'PUT',
      keys: [
        ['transactions'],
        ['envelopes'],
        ['group-splits'],
        ['graph-analytics-current-envelopes'],
        ['graph-analytics-envelopes-month-overview'],
        ['graph-analytics-envelopes-by-year'],
      ],
      timestamp: Date.now(),
    });
  }

  async handleTransactionDeleted(transactionId: string): Promise<void> {
    if (!this.splitModel) return;

    // 0. If deleted tx is a settlement credit tx, detach it from the split row first
    await this.splitModel.update(
      { settlement_transaction_id: null },
      { where: { settlement_transaction_id: transactionId } }
    );

    // 1. Check if deleted tx is a participant's split transaction
    const participantSplit = await this.splitModel.findOne({
      where: { participant_transaction_id: transactionId },
    });
    if (participantSplit) {
      if (participantSplit.status === 'paid') {
        await this.revertSettlement(participantSplit);
      }
      await participantSplit.destroy();
      return;
    }

    // 2. Check if deleted tx is an owner's split transaction -> destroy split row FIRST, then delete pending participant tx
    const ownerSplits = await this.splitModel.findAll({
      where: { owner_transaction_id: transactionId },
    });
    for (const split of ownerSplits) {
      const wasPending = split.status === 'pending';
      const participantTxId = split.participant_transaction_id;
      const participantUserId = split.participant_user_id;

      await split.destroy();

      if (wasPending && participantTxId) {
        await transactionRepo.delete(participantTxId);
        socketService.emitToUser(participantUserId, 'sync:invalidate', {
          resource: 'transactions',
          method: 'DELETE',
          keys: [['transactions'], ['envelopes'], ['group-splits']],
          timestamp: Date.now(),
        });
      }
    }
  }

  async enrichTransactionsWithSplitInfo(
    dtos: TransactionsDTO[]
  ): Promise<TransactionsDTO[]> {
    if (!this.splitModel || dtos.length === 0) return dtos;

    const txIds = dtos.map((d) => d.id);
    const splits = await this.splitModel.findAll({
      where: {
        [Op.or]: [
          { owner_transaction_id: { [Op.in]: txIds } },
          { participant_transaction_id: { [Op.in]: txIds } },
        ],
      },
      include: [
        { model: models.Users, as: 'OwnerUser', attributes: ['id', 'name'] },
        { model: models.Users, as: 'ParticipantUser', attributes: ['id', 'name'] },
      ],
    });

    if (splits.length === 0) return dtos;

    const byOwnerTx = new Map<string, TransactionSplitParticipantDTO[]>();
    const byParticipantTx = new Map<string, TransactionSplitInfoDTO>();

    for (const s of splits) {
      const ownerTxId = s.owner_transaction_id;
      const participantTxId = s.participant_transaction_id;

      const list = byOwnerTx.get(ownerTxId) ?? [];
      list.push({
        id: s.id,
        participantUserId: s.participant_user_id,
        participantName: s.ParticipantUser?.name || '',
        amount: Money.round(Number(s.amount)),
        percentage: s.percentage != null ? Number(s.percentage) : null,
        status: s.status,
        paidAt: s.paid_at ?? null,
      });
      byOwnerTx.set(ownerTxId, list);

      byParticipantTx.set(participantTxId, {
        role: 'participant',
        ownerName: s.OwnerUser?.name || '',
      });
    }

    return dtos.map((dto) => {
      const ownerParticipants = byOwnerTx.get(dto.id);
      if (ownerParticipants && ownerParticipants.length > 0) {
        return {
          ...dto,
          splitInfo: {
            role: 'owner',
            participants: ownerParticipants,
          },
        };
      }
      const participantInfo = byParticipantTx.get(dto.id);
      if (participantInfo) {
        const suffix = participantInfo.ownerName
          ? ` (${participantInfo.ownerName})`
          : '';
        const cleanDescription =
          suffix && dto.description.endsWith(suffix)
            ? dto.description.slice(0, -suffix.length)
            : dto.description;
        return {
          ...dto,
          description: cleanDescription,
          splitInfo: participantInfo,
        };
      }
      return dto;
    });
  }
}

export const billSplitService = new BillSplitService();
