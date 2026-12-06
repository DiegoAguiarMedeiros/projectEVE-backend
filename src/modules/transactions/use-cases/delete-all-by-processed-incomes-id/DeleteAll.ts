
import { UseCase } from "../../../../shared/core/UseCase";
import { Either, Result, left, right } from "../../../../shared/core/Result";
import { AppError } from "../../../../shared/core/AppError";
import { DeleteAllErrors } from "./DeleteAllErrors";
import { DeleteUseCase } from "../delete/DeleteUseCase";
import { Interface as ITransactionRepo } from "../../repos/Interface";
import { DeleteAllDTO } from "./DeleteAllDTO";


type Response = Either<
  DeleteAllErrors.ProcessedIncomesDoesntExistError |
  AppError.UnexpectedError |
  Result<any>,
  Result<void>
>

export class DeleteAll implements UseCase<DeleteAllDTO, Promise<Response>> {
  private deleteUseCase: DeleteUseCase;
  private transactionsRepo: ITransactionRepo;

  constructor(
    deleteUseCase: DeleteUseCase,
    transactionsRepo: ITransactionRepo,
  ) {
    this.deleteUseCase = deleteUseCase;
    this.transactionsRepo = transactionsRepo;
  }

  public async execute(request: DeleteAllDTO): Promise<Response> {
    try {
      const { processedIncomesId, onlyCredits, goalsEnvelopeId } = request;

      const transactions = await this.transactionsRepo.getAllByProcessedIncomesId(processedIncomesId);

      if (!transactions) {
        return left(new DeleteAllErrors.ProcessedIncomesDoesntExistError(processedIncomesId));
      }

      const toDelete = onlyCredits
        ? transactions.filter(
            (tx) =>
              tx.type === 'Credit' ||
              (goalsEnvelopeId &&
                tx.envelopeId.value === goalsEnvelopeId &&
                tx.status === 'transaction.status.pending')
          )
        : transactions;

      for (const transaction of toDelete) {
        await this.deleteUseCase.execute({ id: transaction.id.toString(), userId: '' });
      }

      return right(Result.ok<void>());

    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}
