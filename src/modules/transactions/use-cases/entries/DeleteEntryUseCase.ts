import { AppError } from "../../../../shared/core/AppError";
import { Money } from "../../../../shared/domain/Money";
import { Either, left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Interface as IEnvelopeRepo } from "../../../envelopes/repos/Interface";
import { aggregateEntries } from "../../domain";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { EntriesErrors } from "./EntriesErrors";

export interface DeleteEntryDTO {
  transactionId: string;
  entryId: string;
  userId: string;
}

export type DeleteEntryResponse = Either<
  | EntriesErrors.TransactionNotFound
  | EntriesErrors.EntryNotFound
  | AppError.UnexpectedError,
  Result<void>
>;

export class DeleteEntryUseCase implements UseCase<DeleteEntryDTO, Promise<DeleteEntryResponse>> {
  constructor(
    private repo: ITransactionsRepo,
    private envelopeRepo: IEnvelopeRepo
  ) {}

  async execute(request: DeleteEntryDTO): Promise<DeleteEntryResponse> {
    try {
      const transaction = await this.repo.getById(request.transactionId, request.userId);
      if (!transaction) {
        return left(new EntriesErrors.TransactionNotFound(request.transactionId));
      }

      const existing = await this.repo.getEntryById!(request.entryId);
      if (!existing || existing.transactionId !== transaction.id.toString()) {
        return left(new EntriesErrors.EntryNotFound(request.entryId));
      }

      if (existing.status === "transaction.status.completed" && Money.toCents(existing.amount) > 0) {
        const amount = Money.round(existing.amount);
        const delta = transaction.type === "Debit" ? amount : -amount;
        await this.envelopeRepo.adjustAmount(
          transaction.envelopeId.value,
          delta,
          transaction.referenceYear,
          transaction.referenceMonth
        );
      }

      await this.repo.deleteEntry!(request.entryId);

      const remainingEntries = await this.repo.getEntriesByTransactionId!(transaction.id.toString());
      if (remainingEntries.length === 0) {
        await this.repo.delete(transaction.id.toString());
      } else {
        const agg = aggregateEntries(remainingEntries);
        await this.repo.syncTransactionAggregates!(
          transaction.id.toString(),
          agg.totalAmount,
          agg.latestDate,
          agg.status,
          agg.paymentMethod ?? null,
          agg.creditCardId ?? null
        );
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
