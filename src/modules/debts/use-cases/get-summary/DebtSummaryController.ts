import { Response } from "express";
import { BaseController } from "../../../../shared/infrastructure/http/models/BaseController";
import { DecodedExpressRequest } from "../../../../shared/infrastructure/http/models/DecodedExpressRequest";
import { debtRepo } from "../../repos/implementation";
import { creditCardRepo } from "../../../credit-cards/repos/implementation";

export class DebtSummaryController extends BaseController {
  protected async executeImpl(req: DecodedExpressRequest, res: Response): Promise<any> {
    const month = Number(req.query.month);
    const year = Number(req.query.year);

    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1) {
      return this.clientError(res, "Query parameters month (1-12) and year are required.");
    }

    try {
      const [debts, creditCards] = await Promise.all([
        debtRepo.getAll(req.decoded.id),
        creditCardRepo.getAll(req.decoded.id),
      ]);
      const cardById = new Map(creditCards.map((c) => [c.id.toString(), c]));
      const now = new Date();
      const offsetFromNow = (year - now.getFullYear()) * 12 + (month - 1 - now.getMonth());

      const totalDebt = debts.reduce(
        (sum, debt) => sum + debt.amount.value * debt.installmentsTotal.value,
        0
      );
      const totalPaid = debts.reduce((sum, debt) => {
        const realPaid = debt.installmentsPaid.value;
        const totalInstallments = debt.installmentsTotal.value;

        let effectivePaid: number;
        if (debt.startDate) {
          const startYear = debt.startDate.getFullYear();
          const startMonth = debt.startDate.getMonth();
          const startDay = debt.startDate.getDate();

          let startMonthOffset = 0;
          if (debt.debtType === 'CreditCard' && debt.creditCardId) {
            const card = cardById.get(debt.creditCardId.value);
            if (card) {
              const closingDay = card.closingDay ?? null;
              const dueDay = card.dueDay ?? debt.paymentDay.value;
              const invoiceCloseOffset = closingDay != null && startDay >= closingDay ? 1 : 0;
              const dueAfterCloseOffset = closingDay != null && dueDay < closingDay ? 1 : 0;
              startMonthOffset = invoiceCloseOffset + dueAfterCloseOffset;
            }
          }

          const firstDate = new Date(startYear, startMonth + startMonthOffset, 1);
          const monthsSinceFirst =
            (year - firstDate.getFullYear()) * 12 + (month - 1 - firstDate.getMonth());
          if (monthsSinceFirst < 0) {
            effectivePaid = 0;
          } else {
            const projectedBeforeSelected = Math.min(totalInstallments, monthsSinceFirst);
            const maxUpToSelected = Math.min(totalInstallments, monthsSinceFirst + 1);
            effectivePaid = Math.max(
              projectedBeforeSelected,
              Math.min(realPaid, maxUpToSelected)
            );
          }
        } else {
          effectivePaid = offsetFromNow > 0
            ? Math.min(totalInstallments, realPaid + offsetFromNow)
            : Math.min(realPaid, Math.max(0, Math.min(totalInstallments, realPaid + offsetFromNow)));
        }

        return sum + debt.amount.value * effectivePaid;
      }, 0);

      return this.ok(res, {
        totalDebt: Number(totalDebt.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        totalRemaining: Number((totalDebt - totalPaid).toFixed(2)),
      });
    } catch (error) {
      return this.fail(res, error);
    }
  }
}
