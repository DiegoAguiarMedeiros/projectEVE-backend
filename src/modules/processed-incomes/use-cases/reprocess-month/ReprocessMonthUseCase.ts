import { ProcessAllDTO } from "../../dtos";
import { Interface as IProcessedIncomesRepo } from "../../repos/Interface";
import { Interface as IIncomesRepo } from "../../../incomes/repos/Interface";
import { Interface as ITransactionsRepo } from "../../../transactions/repos/Interface";
import { Interface as IEnvelopesRepo } from "../../../envelopes/repos/Interface";
import { DeleteAll } from "../../../transactions/use-cases/delete-all-by-processed-incomes-id/DeleteAll";
import { Id } from "../../../../shared/domain/Id";
import { Money } from "../../../../shared/domain/Money";
import { UniqueEntityID } from "../../../../shared/domain/UniqueEntityID";
import { AppError } from "../../../../shared/core/AppError";
import { Result, left, right } from "../../../../shared/core/Result";
import { UseCase } from "../../../../shared/core/UseCase";
import { ReprocessMonthResponse } from "./ReprocessMonthResponse";
import { ReprocessMonthErrors } from "./ReprocessMonthErrors";
import { ProcessedIncomes } from "../../domain";
import { Year } from "../../domain/Year";
import { Month } from "../../domain/Month";
import { Day } from "../../domain/Day";

export class ReprocessMonthUseCase implements UseCase<ProcessAllDTO, Promise<ReprocessMonthResponse>> {
  private processedIncomesRepo: IProcessedIncomesRepo;
  private incomesRepo: IIncomesRepo;
  private deleteAllTransactions: DeleteAll;
  private transactionsRepo: ITransactionsRepo;
  private envelopesRepo: IEnvelopesRepo;

  constructor(
    processedIncomesRepo: IProcessedIncomesRepo,
    incomesRepo: IIncomesRepo,
    deleteAllTransactions: DeleteAll,
    transactionsRepo: ITransactionsRepo,
    envelopesRepo: IEnvelopesRepo,
  ) {
    this.processedIncomesRepo = processedIncomesRepo;
    this.incomesRepo = incomesRepo;
    this.deleteAllTransactions = deleteAllTransactions;
    this.transactionsRepo = transactionsRepo;
    this.envelopesRepo = envelopesRepo;
  }

  async execute(request: ProcessAllDTO): Promise<ReprocessMonthResponse> {
    const YearOrError = Year.create({ year: request.year });
    const MonthOrError = Month.create({ month: request.month });
    const UserIdOrError = Id.create(new UniqueEntityID(request.userId));

    const dtoResult = Result.combine([YearOrError, MonthOrError, UserIdOrError]);
    if (dtoResult.isFailure) {
      return left(Result.fail<void>(dtoResult.getErrorValue())) as ReprocessMonthResponse;
    }

    try {
      const allEnvelopes = await this.envelopesRepo.getAll(request.userId);
      const totalPercentage = Money.round(
        Money.sumPercentages(allEnvelopes.map((e) => e.percentage.value))
      );
      if (Money.compare(totalPercentage, 100) !== 0) {
        return left(new ReprocessMonthErrors.EnvelopesNotDistributed()) as ReprocessMonthResponse;
      }

      const incomes = await this.incomesRepo.getAll(request.userId);
      if (incomes.length === 0) {
        return left(new ReprocessMonthErrors.NoIncomesFound()) as ReprocessMonthResponse;
      }

      const userId: Id = UserIdOrError.getValue();
      const year: Year = YearOrError.getValue();
      const month: Month = MonthOrError.getValue();
      const goalsEnvelope = allEnvelopes.find((e) => e.name.value === 'goals');

      const existingForMonth = await this.processedIncomesRepo.getAllByYearMonth(
        request.userId,
        request.year,
        request.month,
      );

      // Remove apenas créditos de salário e metas pendentes dos processamentos anteriores,
      // preservando contas fixas existentes (pagas ou pendentes) e transações manuais.
      for (const existing of existingForMonth) {
        await this.deleteAllTransactions.execute({
          processedIncomesId: existing.id.toString(),
          onlyCredits: true,
          goalsEnvelopeId: goalsEnvelope?.id.toString(),
        });
        if (this.transactionsRepo.detachProcessedIncomes) {
          await this.transactionsRepo.detachProcessedIncomes(existing.id.toString());
        }
        await this.processedIncomesRepo.delete(existing.id.toString());
      }

      for (let index = 0; index < incomes.length; index++) {
        const income = incomes[index];
        const dayOrError = Day.create({ day: income.paymentDay.value });
        if (dayOrError.isFailure) {
          throw new Error(dayOrError.getErrorValue().toString());
        }

        const processedIncomeOrError = ProcessedIncomes.create({
          description: income.description,
          userId,
          year,
          month,
          day: dayOrError.getValue(),
          totalIncomeProcessed: income.amount,
          processedAt: new Date(),
          isReprocessed: false,
          isSplitted: true,
          shouldAddFixedExpenses: index === 0,
        });

        if (processedIncomeOrError.isFailure) {
          throw new Error(processedIncomeOrError.getErrorValue().toString());
        }

        await this.processedIncomesRepo.create(processedIncomeOrError.getValue());
      }

      return right(Result.ok<void>());
    } catch (err) {
      return left(new AppError.UnexpectedError(err)) as ReprocessMonthResponse;
    }
  }
}
