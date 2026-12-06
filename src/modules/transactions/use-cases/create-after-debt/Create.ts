
import { UseCase } from "../../../../shared/core/UseCase";
import { CreateDTO } from "./CreateDTO";
import { Either, Result, left, right } from "../../../../shared/core/Result";
import { AppError } from "../../../../shared/core/AppError";
import { CreateErrors } from "./CreateErrors";
import { CreateUseCase } from "../create/CreateUseCase";
import { Interface as IDebtRepo } from "../../../debts/repos/Interface";
import { Interface as IenvelopeRepo } from "../../../envelopes/repos/Interface";
import { Interface as ICreditCardRepo } from "../../../credit-cards/repos/Interface";
import { DeleteAll } from "../delete-all-by-debt-id/DeleteAll";
import pLimit from 'p-limit';


type Response = Either<
  CreateErrors.DebtDoesntExistError |
  AppError.UnexpectedError |
  Result<any>,
  Result<void>
>

export class Create implements UseCase<CreateDTO, Promise<Response>> {
  private debtRepo: IDebtRepo;
  private createTransactionUseCase: CreateUseCase;
  private envelopeRepo: IenvelopeRepo;
  private deleteAllByDebtId: DeleteAll;
  private creditCardRepo?: ICreditCardRepo;

  constructor(
    debtRepo: IDebtRepo,
    createTransactionUseCase: CreateUseCase,
    envelopeRepo: IenvelopeRepo,
    deleteAllByDebtId: DeleteAll,
    creditCardRepo?: ICreditCardRepo
  ) {
    this.debtRepo = debtRepo;
    this.createTransactionUseCase = createTransactionUseCase;
    this.envelopeRepo = envelopeRepo;
    this.deleteAllByDebtId = deleteAllByDebtId;
    this.creditCardRepo = creditCardRepo;
  }

  public async execute(request: CreateDTO): Promise<Response> {

    const { debtId } = request;

    try {
      const debt = await this.debtRepo.getOnlyById(debtId);

      if (!debt) {
        console.error("Debt not found for ID:", debtId);
        return left(new CreateErrors.DebtDoesntExistError(debtId));
      }

      const envelope = await this.envelopeRepo.getOnlyById(debt.envelopeId.value);

      if (!envelope) {
        console.error("envelope not found for ID:", debt.envelopeId.value);
        return left(new CreateErrors.EnvelopeNotFound(debt.envelopeId.value));
      }

      await this.deleteAllByDebtId.execute({ debtId, userId: envelope.userId.value });

      const baseDate = debt.startDate ?? new Date();
      const currentYear = baseDate.getFullYear();
      const currentMonth = baseDate.getMonth();
      const currentDay = baseDate.getDate();

      const isCreditCardDebt = debt.debtType === 'CreditCard' && !!debt.creditCardId;
      const creditCard =
        isCreditCardDebt && this.creditCardRepo
          ? await this.creditCardRepo.getById(debt.creditCardId!.value, envelope.userId.value)
          : null;

      let startMonthOffset = 0;
      let effectivePaymentDay = debt.paymentDay.value;

      if (isCreditCardDebt) {
        const closingDay = creditCard?.closingDay ?? null;
        const dueDay = creditCard?.dueDay ?? debt.paymentDay.value;
        effectivePaymentDay = dueDay;

        const invoiceCloseOffset =
          closingDay != null && currentDay >= closingDay ? 1 : 0;
        const dueAfterCloseOffset =
          closingDay != null && dueDay < closingDay ? 1 : 0;
        startMonthOffset = invoiceCloseOffset + dueAfterCloseOffset;
      }

      const limit = pLimit(10);
      const promises = [];

      for (let i = debt.installmentsPaid.value + 1; i <= debt.installmentsTotal.value; i++) {
        const installmentIndex = i - debt.installmentsPaid.value - 1;
        const date = new Date(currentYear, currentMonth + startMonthOffset + installmentIndex, 1);
        const month = date.getMonth();
        const year = date.getFullYear();
        const validDay = Math.min(effectivePaymentDay, new Date(year, month + 1, 0).getDate());

        promises.push(
          limit(async () => {
            return await this.createTransactionUseCase.execute({
              description: `${debt!.description.value} - Parcela ${i} de ${debt!.installmentsTotal.value}`,
              amount: debt!.amount.value,
              date: new Date(year, month, validDay),
              referenceYear: year,
              referenceMonth: month + 1,
              type: "Debit",
              status: "transaction.status.pending",
              envelopeId: debt!.envelopeId.value,
              paymentMethod: isCreditCardDebt
                ? 'envelope.transaction.payment_method.CreditCard'
                : 'envelope.transaction.payment_method.Ticket',
              creditCardId: isCreditCardDebt ? debt.creditCardId!.value : undefined,
              userId: envelope.userId.value,
              debtId,
            })
          })
        );
      }

      await Promise.allSettled(promises);

      return right(Result.ok<void>());

    } catch (err) {
      return left(new AppError.UnexpectedError(err));
    }
  }
}