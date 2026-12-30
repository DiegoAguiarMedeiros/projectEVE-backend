import { Response } from 'express';
import { AppError } from '../../../../shared/core/AppError';
import { Either, Result, left, right } from '../../../../shared/core/Result';
import { UseCase } from '../../../../shared/core/UseCase';
import { Balance } from '../../../../shared/domain/Balance';
import { Description } from '../../../../shared/domain/Description';
import { Id } from '../../../../shared/domain/Id';
import { Money } from '../../../../shared/domain/Money';
import { UniqueEntityID } from '../../../../shared/domain/UniqueEntityID';
import { BaseController } from '../../../../shared/infrastructure/http/models/BaseController';
import { DecodedExpressRequest } from '../../../../shared/infrastructure/http/models/DecodedExpressRequest';
import { socketService } from '../../../../shared/infrastructure/services/SocketService';
import { deriveDeterministicUuid, isValidUuid } from '../../../../shared/utils/UuidUtils';
import { Interface as IEnvelopesRepo } from '../../../envelopes/repos/Interface';
import { envelopeRepo } from '../../../envelopes/repos/implementation';
import {
  CreateNotificationUseCase,
  createNotificationUseCase,
} from '../../../notifications/use-cases/create';
import { ProcessedIncomes } from '../../../processed-incomes/domain';
import { Day } from '../../../processed-incomes/domain/Day';
import { Month } from '../../../processed-incomes/domain/Month';
import { Year } from '../../../processed-incomes/domain/Year';
import { Interface as IProcessedIncomesRepo } from '../../../processed-incomes/repos/Interface';
import { processedIncomesRepo } from '../../../processed-incomes/repos/implementation';
import { CreateUseCase as CreateTransactionUseCase } from '../../../transactions/use-cases/create/CreateUseCase';
import { createUseCase as createTransactionUseCaseSingleton } from '../../../transactions/use-cases/create';
import { Interface as IUsersRepo } from '../../../users/repos/Interface';
import { userRepo } from '../../../users/repos/implementation';
import { GroupTransfer } from '../../domain';
import { GroupTransferDTO, TransferGroupFundsDTO } from '../../dtos';
import { GroupTransferMap } from '../../mappers';
import { IGroupsRepository } from '../../repos/Interface';
import { groupsRepo } from '../../repos/implementation';
import { GroupErrors } from '../GroupErrors';

export type TransferGroupFundsResponse = Either<
  | AppError.UnexpectedError
  | GroupErrors.GroupNotFoundError
  | GroupErrors.NotGroupMemberError
  | GroupErrors.ResourceNotFoundError
  | GroupErrors.InvalidTransferError
  | GroupErrors.InsufficientFundsError,
  Result<GroupTransferDTO>
>;

export class TransferGroupFundsUseCase
  implements UseCase<TransferGroupFundsDTO, Promise<TransferGroupFundsResponse>>
{
  constructor(
    private repo: IGroupsRepository,
    private usersRepo: IUsersRepo,
    private envelopesRepo: IEnvelopesRepo,
    private createTxUseCase: CreateTransactionUseCase,
    private processedIncomeRepository: IProcessedIncomesRepo,
    private notifyUseCase: CreateNotificationUseCase
  ) {}

  async execute(request: TransferGroupFundsDTO): Promise<TransferGroupFundsResponse> {
    try {
      const normalizedAmount = Money.round(Number(request.amount));
      if (Number.isNaN(normalizedAmount) || Money.toCents(normalizedAmount) <= 0) {
        return left(new GroupErrors.InvalidTransferError('errors.groups.amount_must_be_positive'));
      }

      const yearNum = Number(request.year);
      const monthNum = Number(request.month);
      if (!yearNum || monthNum < 1 || monthNum > 12) {
        return left(new GroupErrors.InvalidTransferError('errors.groups.invalid_period'));
      }

      if (!request.toUserId || request.fromUserId === request.toUserId) {
        return left(new GroupErrors.InvalidTransferError('errors.groups.cannot_transfer_to_self'));
      }

      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const [senderMember, recipientMember] = await Promise.all([
        this.repo.getMember(request.groupId, request.fromUserId),
        this.repo.getMember(request.groupId, request.toUserId),
      ]);

      if (!senderMember || senderMember.status !== 'accepted') {
        return left(new GroupErrors.NotGroupMemberError());
      }

      if (!recipientMember || recipientMember.status !== 'accepted') {
        return left(
          new GroupErrors.InvalidTransferError('errors.groups.recipient_not_group_member')
        );
      }

      const fromEnvelope = await this.envelopesRepo.getById(
        request.fromEnvelopeId,
        request.fromUserId
      );
      if (!fromEnvelope) {
        return left(new GroupErrors.ResourceNotFoundError());
      }

      const currentEnvelopeBalance = await this.envelopesRepo.getAmount(
        request.fromEnvelopeId,
        yearNum,
        monthNum
      );
      const available = currentEnvelopeBalance !== null ? Money.round(currentEnvelopeBalance) : 0;

      if (Money.compare(available, normalizedAmount) < 0) {
        return left(new GroupErrors.InsufficientFundsError());
      }

      const [fromUser, toUser] = await Promise.all([
        this.usersRepo.getUserByUserId(request.fromUserId),
        this.usersRepo.getUserByUserId(request.toUserId),
      ]);

      const maxDay = new Date(yearNum, monthNum, 0).getDate();
      const transferDay = Math.min(new Date().getDate(), maxDay);
      const transferDate = new Date(yearNum, monthNum - 1, transferDay);

      const customNote = request.description?.trim() || '';
      const senderTxDescription = customNote
        ? `${customNote} (${toUser.name.value})`
        : `group.transfer.sent_to|${toUser.name.value}`;
      const isSenderDescTranslatable = !customNote;

      // 1. Create completed Debit transaction ("conta") on sender's envelope
      const debitTxResult = await this.createTxUseCase.execute({
        id: request.id ? deriveDeterministicUuid(`${request.id}:debit`) : undefined,
        userId: request.fromUserId,
        envelopeId: request.fromEnvelopeId,
        description: senderTxDescription,
        amount: normalizedAmount,
        date: transferDate,
        referenceYear: yearNum,
        referenceMonth: monthNum,
        type: 'Debit',
        status: 'transaction.status.completed',
        paymentMethod: 'envelope.transaction.payment_method.BankTransfer',
        isTranslatable: isSenderDescTranslatable,
      });

      if (debitTxResult.isLeft()) {
        const errVal = debitTxResult.value;
        return left(
          new AppError.UnexpectedError(
            errVal.getErrorValue ? errVal.getErrorValue() : String(errVal)
          )
        );
      }

      const createdTransaction = debitTxResult.value.getValue();

      // 2. Create pending-allocation ProcessedIncome ("Minha Renda") on recipient
      const recipientIncomeDescription = customNote
        ? `${customNote} (${fromUser.name.value})`
        : `${fromUser.name.value} (${group.name})`;

      const piOrError = ProcessedIncomes.create({
        userId: Id.create(new UniqueEntityID(request.toUserId)).getValue(),
        description: Description.create({ description: recipientIncomeDescription }).getValue(),
        day: Day.create({ day: transferDay }).getValue(),
        month: Month.create({ month: monthNum }).getValue(),
        year: Year.create({ year: yearNum }).getValue(),
        totalIncomeProcessed: Balance.create({ balance: normalizedAmount }).getValue(),
        processedAt: new Date(),
        isReprocessed: false,
        isSplitted: false,
        envelopeId: undefined,
        shouldAddFixedExpenses: false,
        isPendingAllocation: true,
      }, request.id ? new UniqueEntityID(deriveDeterministicUuid(`${request.id}:income`)) : undefined);

      if (piOrError.isFailure) {
        return left(new AppError.UnexpectedError(piOrError.getErrorValue()));
      }

      const processedIncome = piOrError.getValue();
      await this.processedIncomeRepository.create(processedIncome);

      // 3. Record GroupTransfer
      const transferLabel = customNote || `${fromUser.name.value} → ${toUser.name.value}`;
      const groupTransfer = GroupTransfer.create({
        groupId: Id.create(new UniqueEntityID(request.groupId)).getValue(),
        fromUserId: Id.create(new UniqueEntityID(request.fromUserId)).getValue(),
        toUserId: Id.create(new UniqueEntityID(request.toUserId)).getValue(),
        fromEnvelopeId: Id.create(new UniqueEntityID(request.fromEnvelopeId)).getValue(),
        transactionId: createdTransaction?.id
          ? Id.create(new UniqueEntityID(createdTransaction.id.toString())).getValue()
          : null,
        processedIncomeId: Id.create(
          new UniqueEntityID(processedIncome.id.toString())
        ).getValue(),
        amount: Balance.create({ balance: normalizedAmount }).getValue(),
        description: transferLabel,
        month: monthNum,
        year: yearNum,
        fromUserName: fromUser.name.value,
        toUserName: toUser.name.value,
        fromEnvelopeName: fromEnvelope.name.value,
      }, request.id ? new UniqueEntityID(request.id) : undefined).getValue();

      await this.repo.createTransfer(groupTransfer);

      // 4. Notify recipient
      await this.notifyUseCase.execute({
        userId: request.toUserId,
        type: 'group_transfer_received',
        title: 'groups.notifications.transfer_received_title',
        message: `${fromUser.name.value}|${normalizedAmount.toFixed(2)}|${group.name}`,
        metadata: {
          groupId: request.groupId,
          groupName: group.name,
          transferId: groupTransfer.id.toString(),
          processedIncomeId: processedIncome.id.toString(),
          amount: normalizedAmount,
          senderId: request.fromUserId,
          senderName: fromUser.name.value,
          month: monthNum,
          year: yearNum,
        },
      });

      // 5. Real-time Socket.IO invalidation for both users
      socketService.emitToUser(request.toUserId, 'sync:invalidate', {
        resource: 'processed-incomes',
        method: 'POST',
        keys: [
          ['processed-incomes'],
          ['processed-incomes-month'],
          ['processed-incomes-total'],
          ['notifications'],
          ['notifications-unread-count'],
          ['group-transfers'],
          ['groups'],
        ],
        timestamp: Date.now(),
      });

      socketService.emitToUser(request.fromUserId, 'sync:invalidate', {
        resource: 'transactions',
        method: 'POST',
        keys: [
          ['transactions'],
          ['envelopes'],
          ['group-transfers'],
          ['groups'],
          ['graph-analytics-current-envelopes'],
          ['graph-analytics-envelopes-month-overview'],
          ['graph-analytics-envelopes-by-year'],
        ],
        timestamp: Date.now(),
      });

      return right(Result.ok<GroupTransferDTO>(GroupTransferMap.toDTO(groupTransfer)));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class TransferGroupFundsController extends BaseController {
  constructor(private useCase: TransferGroupFundsUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: fromUserId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    if (req.body.id !== undefined && req.body.id !== null && !isValidUuid(req.body.id)) {
      return this.clientError(res, 'Invalid UUID provided for transfer id');
    }
    const result = await this.useCase.execute({
      id: req.body.id || undefined,
      groupId,
      fromUserId,
      toUserId: req.body.toUserId,
      fromEnvelopeId: req.body.fromEnvelopeId,
      amount: Number(req.body.amount),
      year: Number(req.body.year),
      month: Number(req.body.month),
      description: req.body.description,
    });

    if (result.isLeft()) {
      const error = result.value;
      if (
        error instanceof GroupErrors.GroupNotFoundError ||
        error instanceof GroupErrors.ResourceNotFoundError
      ) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      if (
        error instanceof GroupErrors.InvalidTransferError ||
        error instanceof GroupErrors.InsufficientFundsError
      ) {
        return this.clientError(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res, result.value.getValue());
  }
}

export class GetGroupTransfersUseCase
  implements
    UseCase<
      { groupId: string; userId: string },
      Promise<
        Either<
          AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupMemberError,
          Result<GroupTransferDTO[]>
        >
      >
    >
{
  constructor(private repo: IGroupsRepository) {}

  async execute(request: {
    groupId: string;
    userId: string;
  }): Promise<
    Either<
      AppError.UnexpectedError | GroupErrors.GroupNotFoundError | GroupErrors.NotGroupMemberError,
      Result<GroupTransferDTO[]>
    >
  > {
    try {
      const group = await this.repo.getGroupById(request.groupId);
      if (!group) {
        return left(new GroupErrors.GroupNotFoundError());
      }

      const membership = await this.repo.getMember(request.groupId, request.userId);
      if (!membership || membership.status !== 'accepted') {
        return left(new GroupErrors.NotGroupMemberError());
      }

      const transfers = await this.repo.getTransfersForGroupAndUser(
        request.groupId,
        request.userId
      );
      return right(
        Result.ok<GroupTransferDTO[]>(transfers.map((t) => GroupTransferMap.toDTO(t)))
      );
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}

export class GetGroupTransfersController extends BaseController {
  constructor(private useCase: GetGroupTransfersUseCase) {
    super();
  }

  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const { id: userId } = req.decoded;
    const { groupId } = req.params as Record<string, string>;
    const result = await this.useCase.execute({ groupId, userId });

    if (result.isLeft()) {
      const error = result.value;
      if (error instanceof GroupErrors.GroupNotFoundError) {
        return this.notFound(res, error.getErrorValue().message);
      }
      if (error instanceof GroupErrors.NotGroupMemberError) {
        return this.forbidden(res, error.getErrorValue().message);
      }
      return this.fail(res, error.getErrorValue());
    }

    return this.ok(res, result.value.getValue());
  }
}

const transferGroupFundsUseCase = new TransferGroupFundsUseCase(
  groupsRepo,
  userRepo,
  envelopeRepo,
  createTransactionUseCaseSingleton,
  processedIncomesRepo,
  createNotificationUseCase
);
const transferGroupFundsController = new TransferGroupFundsController(transferGroupFundsUseCase);

const getGroupTransfersUseCase = new GetGroupTransfersUseCase(groupsRepo);
const getGroupTransfersController = new GetGroupTransfersController(getGroupTransfersUseCase);

export {
  transferGroupFundsUseCase,
  transferGroupFundsController,
  getGroupTransfersUseCase,
  getGroupTransfersController,
};
