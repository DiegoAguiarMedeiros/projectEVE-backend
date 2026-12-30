import { AppError } from "../../../../shared/core/AppError";
import { Money } from "../../../../shared/domain/Money";
import { Either, left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Interface as IEnvelopeRepo } from "../../../envelopes/repos/Interface";
import { PaymentMethod, TransactionEntryProps, TransactionsStatus, aggregateEntries, parseDateOnly, isCardPaymentMethod } from "../../domain";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { EntriesErrors } from "./EntriesErrors";

export interface AddEntryDTO {
  id?: string;
  transactionId: string;
  userId: string;
  amount: number;
  date: Date | string;
  note?: string;
  status?: TransactionsStatus;
  paymentMethod?: PaymentMethod;
  creditCardId?: string;
}

export type AddEntryResponse = Either<
  | EntriesErrors.TransactionNotFound
  | EntriesErrors.InvalidEntry
  | EntriesErrors.ExceedsEnvelopeBudget
  | AppError.UnexpectedError,
  Result<TransactionEntryProps>
>;

export class AddEntryUseCase implements UseCase<AddEntryDTO, Promise<AddEntryResponse>> {
  constructor(
    private repo: ITransactionsRepo,
    private envelopeRepo: IEnvelopeRepo
  ) {}

  async execute(request: AddEntryDTO): Promise<AddEntryResponse> {
    try {
      const rawAmount = Number(request.amount);
      if (Number.isNaN(rawAmount) || !Number.isFinite(rawAmount)) {
        return left(new EntriesErrors.InvalidEntry("Amount must be greater than zero."));
      }
      const amount = Money.round(rawAmount);
      if (Money.toCents(amount) <= 0) {
        return left(new EntriesErrors.InvalidEntry("Amount must be greater than zero."));
      }

      if (!request.date) {
        return left(new EntriesErrors.InvalidEntry("Date is required."));
      }

      const transaction = await this.repo.getById(request.transactionId, request.userId);
      if (!transaction) {
        return left(new EntriesErrors.TransactionNotFound(request.transactionId));
      }

      if (request.id && typeof this.repo.getEntryById === 'function') {
        const existingEntry = await this.repo.getEntryById(request.id);
        if (existingEntry && existingEntry.transactionId === request.transactionId) {
          return right(Result.ok<TransactionEntryProps>(existingEntry));
        }
      }

      const envelope =
        typeof this.envelopeRepo.getById === "function"
          ? await this.envelopeRepo.getById(transaction.envelopeId.value, request.userId)
          : null;
      const envelopeName = envelope?.name?.value;
      if (envelopeName === "debts" || envelopeName === "goals") {
        return left(
          new EntriesErrors.InvalidEntry(
            "Transaction entries are not supported for debts or goals envelopes."
          )
        );
      }

      const entryStatus: TransactionsStatus = request.status ?? "transaction.status.pending";
      const entryDate = parseDateOnly(request.date);

      if (transaction.type === "Debit" && entryStatus === "transaction.status.completed") {
        const currentBalance = await this.envelopeRepo.getAmount(
          transaction.envelopeId.value,
          transaction.referenceYear,
          transaction.referenceMonth
        );
        const available = currentBalance !== null ? Money.round(currentBalance) : 0;
        if (Money.compare(amount, available) > 0) {
          return left(new EntriesErrors.ExceedsEnvelopeBudget());
        }
      }

      // If legacy transaction had no persisted entries yet, materialize its original value as the first entry
      const existingEntries = transaction.entries ?? [];
      if (existingEntries.length === 0 && this.repo.createEntry) {
        await this.repo.createEntry(transaction.id.toString(), {
          amount: Number(transaction.amount.value),
          date: transaction.date,
          status: transaction.status,
          paymentMethod: transaction.paymentMethod,
          creditCardId: transaction.creditCardId?.value,
        });
      }

      const entryPaymentMethod = request.paymentMethod ?? transaction.paymentMethod;
      const entryCreditCardId = isCardPaymentMethod(entryPaymentMethod)
        ? (request.creditCardId ?? (request.paymentMethod ? undefined : transaction.creditCardId?.value))
        : undefined;

      const created = await this.repo.createEntry!(transaction.id.toString(), {
        ...(request.id ? { id: request.id } : {}),
        amount,
        date: entryDate,
        note: request.note?.trim() || undefined,
        status: entryStatus,
        paymentMethod: entryPaymentMethod,
        creditCardId: entryCreditCardId,
      } as any);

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

      if (entryStatus === "transaction.status.completed") {
        const delta = transaction.type === "Debit" ? -amount : amount;
        await this.envelopeRepo.adjustAmount(
          transaction.envelopeId.value,
          delta,
          transaction.referenceYear,
          transaction.referenceMonth
        );
      }

      return right(Result.ok<TransactionEntryProps>(created));
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
