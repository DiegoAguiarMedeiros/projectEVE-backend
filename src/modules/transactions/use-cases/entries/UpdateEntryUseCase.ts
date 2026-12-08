import { AppError } from "../../../../shared/core/AppError";
import { Money } from "../../../../shared/domain/Money";
import { Either, left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Interface as IEnvelopeRepo } from "../../../envelopes/repos/Interface";
import { PaymentMethod, TransactionsStatus, aggregateEntries, parseDateOnly, isCardPaymentMethod } from "../../domain";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { EntriesErrors } from "./EntriesErrors";

export interface UpdateEntryDTO {
  transactionId: string;
  entryId: string;
  userId: string;
  amount?: number;
  date?: Date | string;
  note?: string;
  status?: TransactionsStatus;
  paymentMethod?: PaymentMethod;
  creditCardId?: string | null;
}

export type UpdateEntryResponse = Either<
  | EntriesErrors.TransactionNotFound
  | EntriesErrors.EntryNotFound
  | EntriesErrors.InvalidEntry
  | EntriesErrors.ExceedsEnvelopeBudget
  | AppError.UnexpectedError,
  Result<void>
>;

export class UpdateEntryUseCase implements UseCase<UpdateEntryDTO, Promise<UpdateEntryResponse>> {
  constructor(
    private repo: ITransactionsRepo,
    private envelopeRepo: IEnvelopeRepo
  ) {}

  async execute(request: UpdateEntryDTO): Promise<UpdateEntryResponse> {
    try {
      const transaction = await this.repo.getById(request.transactionId, request.userId);
      if (!transaction) {
        return left(new EntriesErrors.TransactionNotFound(request.transactionId));
      }

      const existing = await this.repo.getEntryById!(request.entryId);
      if (!existing || existing.transactionId !== transaction.id.toString()) {
        return left(new EntriesErrors.EntryNotFound(request.entryId));
      }

      const rawNewAmount = request.amount !== undefined ? Number(request.amount) : Number(existing.amount);
      if (Number.isNaN(rawNewAmount) || !Number.isFinite(rawNewAmount)) {
        return left(new EntriesErrors.InvalidEntry("Amount must be greater than zero."));
      }
      const newAmount = Money.round(rawNewAmount);
      if (Money.toCents(newAmount) <= 0) {
        return left(new EntriesErrors.InvalidEntry("Amount must be greater than zero."));
      }

      const newDate = request.date !== undefined ? parseDateOnly(request.date) : existing.date;
      const newStatus = request.status ?? existing.status;
      const newNote = request.note !== undefined ? (request.note.trim() || undefined) : existing.note;
      const newPaymentMethod =
        request.paymentMethod !== undefined ? request.paymentMethod : existing.paymentMethod;
      const newCreditCardId = isCardPaymentMethod(newPaymentMethod)
        ? (request.creditCardId !== undefined ? (request.creditCardId || undefined) : existing.creditCardId)
        : undefined;

      const oldCompleted = existing.status === "transaction.status.completed" ? Money.round(existing.amount) : 0;
      const newCompleted = newStatus === "transaction.status.completed" ? newAmount : 0;
      const completedDelta = Money.subtract(newCompleted, oldCompleted);

      if (transaction.type === "Debit" && Money.toCents(completedDelta) > 0) {
        const currentBalance = await this.envelopeRepo.getAmount(
          transaction.envelopeId.value,
          transaction.referenceYear,
          transaction.referenceMonth
        );
        const available = currentBalance !== null ? Money.round(currentBalance) : 0;
        if (Money.compare(completedDelta, available) > 0) {
          return left(new EntriesErrors.ExceedsEnvelopeBudget());
        }
      }

      await this.repo.updateEntry!(request.entryId, {
        amount: newAmount,
        date: newDate,
        note: newNote,
        status: newStatus,
        paymentMethod: newPaymentMethod,
        creditCardId: newCreditCardId,
      });

      const allEntries = await this.repo.getEntriesByTransactionId!(transaction.id.toString());
      const agg = aggregateEntries(allEntries);
      await this.repo.syncTransactionAggregates!(
        transaction.id.toString(),
        agg.totalAmount,
        agg.latestDate,
        agg.status,
        agg.paymentMethod ?? null,
        agg.creditCardId ?? null
      );

      if (completedDelta !== 0) {
        const delta = transaction.type === "Debit" ? -completedDelta : completedDelta;
        await this.envelopeRepo.adjustAmount(
          transaction.envelopeId.value,
          delta,
          transaction.referenceYear,
          transaction.referenceMonth
        );
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
