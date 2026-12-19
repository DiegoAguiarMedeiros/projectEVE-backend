import { AppError } from "../../../../shared/core/AppError";
import { Money } from "../../../../shared/domain/Money";
import { Either, left, Result, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { Interface as IEnvelopeRepo } from "../../../envelopes/repos/Interface";
import { TransactionsStatus, aggregateEntries } from "../../domain";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { BillSplitService } from "../../services/BillSplitService";
import { EntriesErrors } from "./EntriesErrors";

export interface UpdateEntryStatusDTO {
  transactionId: string;
  entryId: string;
  userId: string;
  status: TransactionsStatus;
}

export type UpdateEntryStatusResponse = Either<
  | EntriesErrors.TransactionNotFound
  | EntriesErrors.EntryNotFound
  | EntriesErrors.ExceedsEnvelopeBudget
  | AppError.UnexpectedError,
  Result<void>
>;

export class UpdateEntryStatusUseCase
  implements UseCase<UpdateEntryStatusDTO, Promise<UpdateEntryStatusResponse>>
{
  constructor(
    private repo: ITransactionsRepo,
    private envelopeRepo: IEnvelopeRepo,
    private billSplitService?: BillSplitService
  ) {}

  async execute(request: UpdateEntryStatusDTO): Promise<UpdateEntryStatusResponse> {
    try {
      const transaction = await this.repo.getById(request.transactionId, request.userId);
      if (!transaction) {
        return left(new EntriesErrors.TransactionNotFound(request.transactionId));
      }

      const existing = await this.repo.getEntryById!(request.entryId);
      if (!existing || existing.transactionId !== transaction.id.toString()) {
        return left(new EntriesErrors.EntryNotFound(request.entryId));
      }

      const oldStatus = existing.status;
      const newStatus = request.status;

      const oldCompleted = oldStatus === "transaction.status.completed" ? Money.round(existing.amount) : 0;
      const newCompleted = newStatus === "transaction.status.completed" ? Money.round(existing.amount) : 0;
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

      await this.repo.updateEntryStatus!(request.entryId, newStatus);

      const allEntries = await this.repo.getEntriesByTransactionId!(transaction.id.toString());
      const agg = aggregateEntries(allEntries);
      await this.repo.syncTransactionAggregates!(
        transaction.id.toString(),
        agg.totalAmount,
        agg.latestDate,
        agg.status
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

      if (this.billSplitService) {
        await this.billSplitService.handleParticipantTransactionStatusChange(
          transaction.id.toString(),
          agg.status
        );
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
