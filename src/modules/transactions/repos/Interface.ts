
import { ICRUD } from "../../../shared/domain/repos/ICRUD";
import { PaymentMethod, TransactionEntryProps, Transactions, TransactionsStatus, TransactionsType } from "../domain";

export interface Interface extends ICRUD<Transactions> {
    countAll?(id: string): Promise<number>;
    getAllByEnvelope(id: string, envelope: string, year: number, month: number, page?: number, pageSize?: number, orderBy?: string, order?: string, type?: TransactionsType): Promise<Transactions[]>
    countAllByEnvelope?(id: string, envelope: string, year: number, month: number, type?: TransactionsType): Promise<number>;
    getAllByCard?(userId: string, cardId: string, year: number, month: number, page?: number, pageSize?: number, orderBy?: string, order?: string, type?: TransactionsType): Promise<Transactions[]>;
    countAllByCard?(userId: string, cardId: string, year: number, month: number, type?: TransactionsType): Promise<number>;
    getCardsMonthlySummary?(userId: string, year: number, month: number): Promise<Record<string, { total: number; count: number }>>;
    getAllByProcessedIncomesId(processedIncomesId: string): Promise<Transactions[]>
    getAllByDebtId(debtId: string): Promise<Transactions[]>
    updateStatus(id: string, status: TransactionsStatus): Promise<boolean>;
    getIncomesMonthOverview(year: number, month: number, userId: string): Promise<number>;
    getGoalsMonthOverview(year: number, month: number, userId: string): Promise<number>;
    getGoalsCumulativeAmount(year: number, month: number, userId: string): Promise<number>;
    getExpensesMonthOverview(year: number, month: number, userId: string): Promise<number>;
    getIncomesByYear(year: number, userId: string): Promise<number[]>;
    getGoalsByYear(year: number, userId: string): Promise<number[]>;
    getExpensesByYear(year: number, userId: string): Promise<number[]>;
    getUpcomingPendingTransaction(userId: string, page?: number, pageSize?: number, orderBy?: string, order?: string, year?: number, month?: number): Promise<Transactions[]>;
    countUpcomingPendingTransaction?(userId: string, year?: number, month?: number): Promise<number>;
    resetToUnprocessed(processedIncomesId: string): Promise<void>;
    getDebtTransactionsByMonth(userId: string, year: number, month: number): Promise<Transactions[]>;
    getMonthlyProcessedCreditsByEnvelope?(envelopeId: string, year: number, month: number): Promise<number>;
    resetDebtsByMonth(userId: string, year: number, month: number): Promise<void>;
    getOrphanedTransactionsByMonth(userId: string, year: number, month: number): Promise<Transactions[]>;
    deleteOrphanedByUserAndMonth(userId: string, year: number, month: number): Promise<void>;
    deleteNonDebtByUserAndMonth(userId: string, year: number, month: number): Promise<void>;
    existsByDescriptionAndMonth(userId: string, description: string, year: number, month: number): Promise<boolean>;
    existsByEnvelopeDescriptionAndMonth?(envelopeId: string, description: string, year: number, month: number): Promise<boolean>;
    detachProcessedIncomes?(processedIncomesId: string): Promise<void>;
    getTotalPendingDebitsByEnvelope(envelopeId: string, year: number, month: number): Promise<number>;
    createEntry?(transactionId: string, entry: Omit<TransactionEntryProps, 'id' | 'transactionId'>): Promise<TransactionEntryProps>;
    updateEntry?(entryId: string, entry: Partial<Omit<TransactionEntryProps, 'id' | 'transactionId'>>): Promise<boolean>;
    updateEntryStatus?(entryId: string, status: TransactionsStatus): Promise<boolean>;
    deleteEntry?(entryId: string): Promise<boolean>;
    getEntryById?(entryId: string): Promise<TransactionEntryProps | null>;
    getEntriesByTransactionId?(transactionId: string): Promise<TransactionEntryProps[]>;
    replaceEntries?(transactionId: string, entries: Omit<TransactionEntryProps, 'transactionId'>[]): Promise<TransactionEntryProps[]>;
    syncTransactionAggregates?(
        transactionId: string,
        amount: number,
        date: Date,
        status: TransactionsStatus,
        paymentMethod?: PaymentMethod | null,
        creditCardId?: string | null
    ): Promise<void>;
}
