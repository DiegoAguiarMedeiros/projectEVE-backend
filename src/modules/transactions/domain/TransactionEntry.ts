import { Money } from "../../../shared/domain/Money";
import { PaymentMethod } from "./PaymentMethod";
import { TransactionsStatus } from "./TransactionsStatus";

export interface TransactionEntryProps {
  id?: string;
  transactionId?: string;
  amount: number;
  date: Date;
  note?: string;
  status: TransactionsStatus;
  paymentMethod?: PaymentMethod;
  creditCardId?: string;
  creditCardName?: string;
  creditCardDueDay?: number | null;
  creditCardClosingDay?: number | null;
}

export function parseDateOnly(value: string | Date): Date {
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00`);
  }
  return new Date(value);
}

export function aggregateEntries(entries: TransactionEntryProps[]): {
  totalAmount: number;
  latestDate: Date;
  status: TransactionsStatus;
  completedAmount: number;
  paymentMethod?: PaymentMethod;
  creditCardId?: string;
} {
  if (!entries || entries.length === 0) {
    return {
      totalAmount: 0,
      latestDate: new Date(),
      status: "transaction.status.pending",
      completedAmount: 0,
      paymentMethod: undefined,
      creditCardId: undefined,
    };
  }

  let totalCents = 0;
  let completedCents = 0;
  let latestDate = parseDateOnly(entries[0].date);
  let allCompleted = true;
  let allCancelled = true;
  let hasOverdue = false;

  for (const entry of entries) {
    const amtCents = Money.toCents(entry.amount) || 0;
    totalCents += amtCents;

    if (entry.status === "transaction.status.completed") {
      completedCents += amtCents;
    } else {
      allCompleted = false;
    }

    if (entry.status !== "transaction.status.cancelled") {
      allCancelled = false;
    }

    if (entry.status === "transaction.status.overdue") {
      hasOverdue = true;
    }

    const d = parseDateOnly(entry.date);
    if (d.getTime() > latestDate.getTime()) {
      latestDate = d;
    }
  }

  let status: TransactionsStatus = "transaction.status.pending";
  if (allCompleted) {
    status = "transaction.status.completed";
  } else if (allCancelled) {
    status = "transaction.status.cancelled";
  } else if (hasOverdue) {
    status = "transaction.status.overdue";
  }

  const singleEntry = entries.length === 1 ? entries[0] : undefined;
  const paymentMethod = singleEntry?.paymentMethod;
  const creditCardId =
    paymentMethod === "envelope.transaction.payment_method.CreditCard" ||
    paymentMethod === "envelope.transaction.payment_method.DebitCard"
      ? singleEntry?.creditCardId
      : undefined;

  return {
    totalAmount: Money.fromCents(totalCents),
    latestDate,
    status,
    completedAmount: Money.fromCents(completedCents),
    paymentMethod,
    creditCardId,
  };
}
