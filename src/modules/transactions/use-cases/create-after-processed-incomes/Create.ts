
import { UseCase } from "../../../../shared/core/UseCase";
import { Repository as IRepo } from "../../repos/implementation/Repository";
import { CreateDTO } from "./CreateDTO";
import { Either, Result, left, right } from "../../../../shared/core/Result";
import { AppError } from "../../../../shared/core/AppError";
import { CreateErrors } from "./CreateErrors";
import { ProcessedIncomes } from "../../../processed-incomes/domain/ProcessedIncomes";
import { CreateUseCase } from "../create/CreateUseCase";
import { Interface as IProcessedIncomesRepo } from "../../../processed-incomes/repos/Interface";
import { Interface as IEnvelopsRepo } from "../../../envelopes/repos/Interface";
import { Interface as IFixedExpensesRepo } from "../../../fixed-expenses/repos/Interface";
import { Interface as IGoalsRepo } from "../../../goals/repos/Interface";
import { Interface as ITransactionsRepo } from "../../repos/Interface";
import { Envelopes } from "../../../envelopes/domain/Envelopes";
import { Money } from "../../../../shared/domain/Money";
import pLimit from 'p-limit';
import { DeleteAll } from "../delete-all-by-processed-incomes-id/DeleteAll";


type Response = Either<
  CreateErrors.ProcessedIncomesDoesntExistError |
  AppError.UnexpectedError |
  Result<any>,
  Result<void>
>

export class Create implements UseCase<CreateDTO, Promise<Response>> {
  private processedIncomesRepo: IProcessedIncomesRepo;
  private createUseCase: CreateUseCase
  private envelopsRepo: IEnvelopsRepo;
  private fixedExpensesRepo: IFixedExpensesRepo;
  private goalsRepo: IGoalsRepo;
  private deleteAllByProcessedIncomes: DeleteAll;
  private transactionsRepo: ITransactionsRepo;

  constructor(processedIncomesRepo: IProcessedIncomesRepo,
    createUseCase: CreateUseCase,
    envelopsRepo: IEnvelopsRepo,
    fixedExpensesRepo: IFixedExpensesRepo,
    goalsRepo: IGoalsRepo,
    deleteAllByProcessedIncomes: DeleteAll,
    transactionsRepo: ITransactionsRepo,
  ) {
    this.processedIncomesRepo = processedIncomesRepo;
    this.createUseCase = createUseCase;
    this.envelopsRepo = envelopsRepo;
    this.fixedExpensesRepo = fixedExpensesRepo;
    this.goalsRepo = goalsRepo;
    this.deleteAllByProcessedIncomes = deleteAllByProcessedIncomes;
    this.transactionsRepo = transactionsRepo;
  }

  public async execute(request: CreateDTO): Promise<Response> {
    try {
      const { processedIncomesId } = request;

      const processedIncomes = await this.processedIncomesRepo.getOnlyById(processedIncomesId);

      if (!processedIncomes) {
        console.error("ProcessedIncomes not found for ID:", processedIncomesId);
        return left(new CreateErrors.ProcessedIncomesDoesntExistError(processedIncomesId));
      }

      if (processedIncomes.isPendingAllocation) {
        return right(Result.ok<void>());
      }

      const envelopes = await this.envelopsRepo.getAll(processedIncomes.userId.value);

      if (!envelopes) {
        console.error("Envelope not found for user ID:", processedIncomesId);
        return left(new CreateErrors.ProcessedIncomesDoesntExistError(processedIncomesId));
      }

      const fixedExpenses = await this.fixedExpensesRepo.getAll(processedIncomes.userId.value);
      const goals = await this.goalsRepo.getAll(processedIncomes.userId.value);


      if (processedIncomes.isReprocessed) {
        const goalsEnvelope = envelopes.find((e) => e.name.value === 'goals');
        await this.deleteAllByProcessedIncomes.execute({
          processedIncomesId,
          onlyCredits: true,
          goalsEnvelopeId: goalsEnvelope?.id.toString(),
        });
      }



      const clampDay = (year: number, month: number, day: number) =>
        Math.min(day, new Date(year, month, 0).getDate());

      if (!processedIncomes.isSplitted) {
        if (processedIncomes.envelopeId) {
          if (typeof this.envelopsRepo.adjustAmount === 'function') {
            for (const env of envelopes) {
              await this.envelopsRepo.adjustAmount(
                env.id.toString(),
                0,
                processedIncomes.year.value,
                processedIncomes.month.value
              );
            }
          }
          const validDay = clampDay(processedIncomes.year.value, processedIncomes.month.value, processedIncomes.day.value);
          await this.createUseCase.execute({
            processedIncomesId: processedIncomesId,
            envelopeId: processedIncomes.envelopeId.value,
            description: `deposit.salary|${processedIncomes.month.value}/${processedIncomes.year.value}`,
            amount: processedIncomes.totalIncomeProcessed.value,
            date: new Date(processedIncomes.year.value, processedIncomes.month.value - 1, validDay),
            referenceYear: processedIncomes.year.value,
            referenceMonth: processedIncomes.month.value,
            type: "Credit",
            status: "transaction.status.completed",
            paymentMethod: 'envelope.transaction.payment_method.Cash',
            userId: processedIncomes.userId.value,
            isTranslatable: true
          });
        }

        if (!processedIncomes.isReprocessed && processedIncomes.shouldAddFixedExpenses && fixedExpenses) {
          for (const fixedExpense of fixedExpenses) {
            const alreadyExists = this.transactionsRepo.existsByEnvelopeDescriptionAndMonth
              ? await this.transactionsRepo.existsByEnvelopeDescriptionAndMonth(
                  fixedExpense.envelopeId.value,
                  fixedExpense.description.value,
                  processedIncomes.year.value,
                  processedIncomes.month.value
                )
              : false;
            if (alreadyExists) {
              continue;
            }
            const validDay = clampDay(processedIncomes.year.value, processedIncomes.month.value, fixedExpense.paymentDay.value);
            await this.createUseCase.execute({
              processedIncomesId: processedIncomesId,
              envelopeId: fixedExpense.envelopeId.value,
              description: fixedExpense.description.value,
              amount: fixedExpense.amount.value,
              date: new Date(processedIncomes.year.value, processedIncomes.month.value - 1, validDay),
              referenceYear: processedIncomes.year.value,
              referenceMonth: processedIncomes.month.value,
              type: "Debit",
              status: "transaction.status.pending",
              paymentMethod: fixedExpense.paymentMethod,
              creditCardId:
                fixedExpense.paymentMethod === 'envelope.transaction.payment_method.CreditCard' ||
                fixedExpense.paymentMethod === 'envelope.transaction.payment_method.DebitCard'
                  ? fixedExpense.creditCardId?.value
                  : undefined,
              userId: processedIncomes.userId.value
            });
          }
        }

        return right(Result.ok<void>());
      }

      if (processedIncomes.isSplitted) {
        if (typeof this.envelopsRepo.adjustAmount === 'function') {
          for (const env of envelopes) {
            await this.envelopsRepo.adjustAmount(
              env.id.toString(),
              0,
              processedIncomes.year.value,
              processedIncomes.month.value
            );
          }
        }

        const limit = pLimit(10);
        const creditPromises: any[] = [];
        const goalPromises: any[] = [];
        const year = processedIncomes.year.value;
        const month = processedIncomes.month.value;
        const totalIncome = processedIncomes.totalIncomeProcessed.value;
        const incomeDay = clampDay(year, month, processedIncomes.day.value);
        const incomeDate = new Date(year, month - 1, incomeDay);

        const debtsEnvelope = envelopes.find((e) => e.name.value === 'debts');
        let debtAmountForMonth = 0;

        if (debtsEnvelope) {
          const monthlyDebtTxs = await this.transactionsRepo.getDebtTransactionsByMonth(
            processedIncomes.userId.value,
            year,
            month
          );
          const monthlyDebtTotal = Money.sum(
            monthlyDebtTxs.map((tx) => tx.amount.value)
          );

          const alreadyCredited = this.transactionsRepo.getMonthlyProcessedCreditsByEnvelope
            ? await this.transactionsRepo.getMonthlyProcessedCreditsByEnvelope(
                debtsEnvelope.id.toString(),
                year,
                month
              )
            : 0;

          const remainingDebtNeeded = Math.max(
            0,
            Money.subtract(monthlyDebtTotal, alreadyCredited)
          );
          debtAmountForMonth = Money.round(Math.min(totalIncome, remainingDebtNeeded));
        }

        const otherEnvelopes = envelopes.filter((e) => e.name.value !== 'debts');
        const remainingIncome = Math.max(
          0,
          Money.subtract(totalIncome, debtAmountForMonth)
        );

        // Distribui remainingIncome em centavos usando o método do maior resto
        // para garantir que a soma das parcelas seja exatamente igual à renda restante.
        const allocatedAmounts = Money.distributeByPercentages(
          remainingIncome,
          otherEnvelopes.map((e) => ({
            id: e.id.toString(),
            percentage: e.percentage.value,
          }))
        );

        envelopes.forEach(envelope => {
          const isDebts = envelope.name.value === 'debts';
          const envelopeAmount = isDebts
            ? debtAmountForMonth
            : (allocatedAmounts.get(envelope.id.toString()) ?? 0);

          if (envelopeAmount > 0) {
            creditPromises.push(
              limit(async () => {
                return await this.createUseCase.execute({
                  processedIncomesId: processedIncomesId,
                  envelopeId: envelope.id.toString(),
                  description: `deposit.salary|${month}/${year}`,
                  amount: envelopeAmount,
                  date: incomeDate,
                  referenceYear: year,
                  referenceMonth: month,
                  type: "Credit",
                  status: "transaction.status.completed",
                  paymentMethod: 'envelope.transaction.payment_method.Cash',
                  userId: envelope.userId.value,
                  isTranslatable: true
                });
              })
            );
          }

          if (envelope.name.value === 'goals' && goals && envelopeAmount > 0) {
            goals.forEach(goal => {
              goalPromises.push(
                limit(async () => {
                  const goalAlreadyExists = this.transactionsRepo.existsByEnvelopeDescriptionAndMonth
                    ? await this.transactionsRepo.existsByEnvelopeDescriptionAndMonth(
                        goal.envelopeId.value,
                        goal.description.value,
                        year,
                        month
                      )
                    : false;
                  if (goalAlreadyExists) {
                    return;
                  }
                  return await this.createUseCase.execute({
                    processedIncomesId: processedIncomesId,
                    envelopeId: goal.envelopeId.value,
                    description: goal.description.value,
                    amount: Money.percentageOf(envelopeAmount, goal.percentage.value),
                    date: incomeDate,
                    referenceYear: year,
                    referenceMonth: month,
                    type: "Debit",
                    status: "transaction.status.pending",
                    paymentMethod: 'envelope.transaction.payment_method.Cash',
                    userId: processedIncomes.userId.value
                  });
                })
              );
            });
          }

        });

        await Promise.allSettled(creditPromises);
        await Promise.allSettled(goalPromises);

        if (!processedIncomes.isReprocessed && processedIncomes.shouldAddFixedExpenses && fixedExpenses) {
          for (const fixedExpense of fixedExpenses) {
            const alreadyExists = this.transactionsRepo.existsByEnvelopeDescriptionAndMonth
              ? await this.transactionsRepo.existsByEnvelopeDescriptionAndMonth(
                  fixedExpense.envelopeId.value,
                  fixedExpense.description.value,
                  processedIncomes.year.value,
                  processedIncomes.month.value
                )
              : false;
            if (alreadyExists) {
              continue;
            }
            const validDay = clampDay(processedIncomes.year.value, processedIncomes.month.value, fixedExpense.paymentDay.value);
            await this.createUseCase.execute({
              processedIncomesId: processedIncomesId,
              envelopeId: fixedExpense.envelopeId.value,
              description: fixedExpense.description.value,
              amount: fixedExpense.amount.value,
              date: new Date(processedIncomes.year.value, processedIncomes.month.value - 1, validDay),
              referenceYear: processedIncomes.year.value,
              referenceMonth: processedIncomes.month.value,
              type: "Debit",
              status: "transaction.status.pending",
              paymentMethod: fixedExpense.paymentMethod,
              creditCardId:
                fixedExpense.paymentMethod === 'envelope.transaction.payment_method.CreditCard' ||
                fixedExpense.paymentMethod === 'envelope.transaction.payment_method.DebitCard'
                  ? fixedExpense.creditCardId?.value
                  : undefined,
              userId: processedIncomes.userId.value
            });
          }
        }
      }
      return right(Result.ok<void>());

    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}