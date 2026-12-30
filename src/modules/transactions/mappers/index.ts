import { TransactionsDTO } from "../dtos";
import { Percentage } from "../../../shared/domain/Percentage";
import { Balance } from "../../../shared/domain/Balance";
import { Color } from "../../../shared/domain/Color";
import { Result } from "../../../shared/core/Result";
import { Description } from "../../../shared/domain/Description";
import { Id } from "../../../shared/domain/Id";
import { Name } from "../../../shared/domain/Name";
import { UniqueEntityID } from "../../../shared/domain/UniqueEntityID";
import { Mapper } from "../../../shared/mappers/Mapper";
import { PaymentMethod, Transactions, TransactionsStatus, parseDateOnly } from "../domain";
import { MONTHS } from "../../../shared/constants/months";

export function getEffectiveDueDate(
  date: Date,
  paymentMethod?: PaymentMethod,
  creditCardDueDay?: number | null,
  creditCardClosingDay?: number | null
): Date {
  const purchaseYear = date.getFullYear();
  const purchaseMonth = date.getMonth();
  const purchaseDay = date.getDate();

  if (
    paymentMethod === 'envelope.transaction.payment_method.CreditCard' &&
    creditCardDueDay != null &&
    creditCardDueDay >= 1 &&
    creditCardDueDay <= 31
  ) {
    let monthOffset = 0;
    if (creditCardClosingDay != null && creditCardClosingDay >= 1 && creditCardClosingDay <= 31) {
      const invoiceCloseOffset = purchaseDay >= creditCardClosingDay ? 1 : 0;
      const dueAfterCloseOffset = creditCardDueDay < creditCardClosingDay ? 1 : 0;
      monthOffset = invoiceCloseOffset + dueAfterCloseOffset;
    } else if (purchaseDay > creditCardDueDay) {
      monthOffset = 1;
    }

    const target = new Date(purchaseYear, purchaseMonth + monthOffset, 1);
    const targetYear = target.getFullYear();
    const targetMonth = target.getMonth();
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const validDay = Math.min(creditCardDueDay, lastDay);
    return new Date(targetYear, targetMonth, validDay);
  }

  return new Date(purchaseYear, purchaseMonth, purchaseDay);
}

function isPastPaymentDate(
  date: Date,
  paymentMethod?: PaymentMethod,
  creditCardDueDay?: number | null,
  creditCardClosingDay?: number | null
): boolean {
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dueDate = getEffectiveDueDate(date, paymentMethod, creditCardDueDay, creditCardClosingDay);
  return dueDate < todayStart;
}

function resolveEffectiveStatus(
  status: TransactionsStatus,
  date: Date,
  paymentMethod?: PaymentMethod,
  creditCardDueDay?: number | null,
  creditCardClosingDay?: number | null
): TransactionsStatus {
  if (
    status === 'transaction.status.pending' &&
    isPastPaymentDate(date, paymentMethod, creditCardDueDay, creditCardClosingDay)
  ) {
    return 'transaction.status.overdue';
  }
  return status;
}

export class TransactionsMap implements Mapper<Transactions> {

  public static toAnalyticsEnvelopesByYear(data: any[]): number[] {
    const rowMap = new Map(data.map(r => [Number(r.month), Number(r.amount)]));
    return MONTHS.map((_, index) => rowMap.get(index + 1) ?? 0);
  }

  public static toDTO(transactions: Transactions): TransactionsDTO {
    const mappedEntries = transactions.entries.map((entry) => {
      const entryPaymentMethod = entry.paymentMethod ?? transactions.paymentMethod;
      const entryDueDay = entry.creditCardDueDay ?? (entry.creditCardId ? null : transactions.creditCardDueDay);
      const entryClosingDay = entry.creditCardClosingDay ?? (entry.creditCardId ? null : transactions.creditCardClosingDay);
      return {
        id: entry.id,
        transactionId: entry.transactionId ?? transactions.id.toString(),
        amount: Number(entry.amount),
        date: entry.date,
        note: entry.note,
        status: resolveEffectiveStatus(
          entry.status,
          entry.date,
          entryPaymentMethod,
          entryDueDay,
          entryClosingDay
        ),
        paymentMethod: entry.paymentMethod,
        creditCardId: entry.creditCardId,
        creditCardName: entry.creditCardName,
        creditCardDueDay: entryDueDay,
        creditCardClosingDay: entryClosingDay,
      };
    });

    const hasOverdueEntry = mappedEntries.some(
      (entry) => entry.status === 'transaction.status.overdue'
    );
    const effectiveStatus: TransactionsStatus =
      mappedEntries.length > 0
        ? (transactions.status === 'transaction.status.pending' && hasOverdueEntry
            ? 'transaction.status.overdue'
            : transactions.status)
        : resolveEffectiveStatus(
            transactions.status,
            transactions.date,
            transactions.paymentMethod,
            transactions.creditCardDueDay,
            transactions.creditCardClosingDay
          );

    return {
      id: transactions.id.toString(),
      description: transactions.description.value,
      envelopeId: transactions.envelopeId.value,
      creditCardId: transactions.creditCardId?.value,
      creditCardName: transactions.creditCardName,
      creditCardDueDay: transactions.creditCardDueDay,
      creditCardClosingDay: transactions.creditCardClosingDay,
      processedIncomesId: transactions.processedIncomesId?.value,
      debtId: transactions.debtId?.value,
      amount: transactions.amount.value,
      date: transactions.date,
      referenceYear: transactions.referenceYear,
      referenceMonth: transactions.referenceMonth,
      type: transactions.type,
      status: effectiveStatus,
      paymentMethod: transactions.paymentMethod,
      isTranslatable: transactions.isTranslatable,
      entries: mappedEntries,
      version: transactions.version,
    };
  }

  public static toDomain(raw: any): Transactions {
    const ProcessedIncomesIdOrError = Id.create(new UniqueEntityID(raw.processed_incomes_id));
    ProcessedIncomesIdOrError.isFailure ? console.error(ProcessedIncomesIdOrError.getErrorValue()) : '';

    const EnvelopeIdOrError = Id.create(new UniqueEntityID(raw.envelope_id));
    EnvelopeIdOrError.isFailure ? console.error(EnvelopeIdOrError.getErrorValue()) : '';

    const CreditCardIdOrError = raw.credit_card_id ? Id.create(new UniqueEntityID(raw.credit_card_id)) : null;
    const DebtIdOrError = raw.debt_id ? Id.create(new UniqueEntityID(raw.debt_id)) : null;

    const DescriptionOrError = Description.create({ description: raw.description });
    DescriptionOrError.isFailure ? console.error(DescriptionOrError.getErrorValue()) : '';

    const AmountOrError = Balance.create({ balance: raw.amount });
    AmountOrError.isFailure ? console.error(AmountOrError.getErrorValue()) : '';

    const parsedDate = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? new Date(`${raw.date}T12:00:00`)
      : new Date(raw.date);

    const rawEntries = Array.isArray(raw.Entries) ? raw.Entries : (Array.isArray(raw.entries) ? raw.entries : []);
    const entries = rawEntries.map((entry: any) => ({
      id: entry.id,
      transactionId: entry.transaction_id ?? entry.transactionId ?? raw.id,
      amount: Number(entry.amount),
      date: parseDateOnly(entry.date),
      note: entry.note ?? undefined,
      status: entry.status,
      paymentMethod: entry.payment_method ?? entry.paymentMethod ?? undefined,
      creditCardId: entry.credit_card_id ?? entry.creditCardId ?? undefined,
      creditCardName: entry.CreditCard?.name ?? entry.credit_card_name ?? entry.creditCardName ?? undefined,
      creditCardDueDay: entry.CreditCard?.due_day ?? entry.credit_card_due_day ?? entry.creditCardDueDay ?? null,
      creditCardClosingDay: entry.CreditCard?.closing_day ?? entry.credit_card_closing_day ?? entry.creditCardClosingDay ?? null,
    }));

    const debtOrError = Transactions.create(
      {
        processedIncomesId: raw.processed_incomes_id ? ProcessedIncomesIdOrError.getValue() : undefined,
        creditCardId: CreditCardIdOrError ? CreditCardIdOrError.getValue() : undefined,
        creditCardName: raw.credit_card_name ?? undefined,
        creditCardDueDay: raw.credit_card_due_day ?? raw.CreditCard?.due_day ?? null,
        creditCardClosingDay: raw.credit_card_closing_day ?? raw.CreditCard?.closing_day ?? null,
        debtId: DebtIdOrError ? DebtIdOrError.getValue() : undefined,
        envelopeId: EnvelopeIdOrError.getValue(),
        description: DescriptionOrError.getValue(),
        amount: AmountOrError.getValue(),
        date: parsedDate,
        referenceYear: raw.reference_year != null ? Number(raw.reference_year) : parsedDate.getFullYear(),
        referenceMonth: raw.reference_month != null ? Number(raw.reference_month) : parsedDate.getMonth() + 1,
        type: raw.type,
        status: raw.status,
        paymentMethod: raw.payment_method ?? undefined,
        isTranslatable: raw.is_translatable,
        entries,
      }, new UniqueEntityID(raw.id));

    debtOrError.isFailure ? console.error(debtOrError.getErrorValue()) : '';

    const tx = debtOrError.getValue();
    if (raw.version != null) tx.setVersion(Number(raw.version));
    return tx;
  }

  public static async toPersistence(transactions: Transactions): Promise<any> {

    return {
      id: transactions.id.toString(),
      description: transactions.description.value,
      amount: transactions.amount.value,
      date: transactions.date,
      reference_year: transactions.referenceYear,
      reference_month: transactions.referenceMonth,
      status: transactions.status,
      type: transactions.type,
      payment_method: transactions.paymentMethod ?? null,
      envelope_id: transactions.envelopeId.value,
      credit_card_id: transactions.creditCardId?.value ?? null,
      processed_incomes_id: transactions.processedIncomesId?.value ?? null,
      debt_id: transactions.debtId?.value ?? null,
      is_translatable: transactions.isTranslatable,
    };
  }
}
