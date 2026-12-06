export type DebtType =
  | 'Loan'
  | 'Financing'
  | 'CreditCard'
  | 'Installment'
  | 'Overdraft'
  | 'Personal'
  | 'Taxes'
  | 'Other';

export const ALL_DEBT_TYPES: DebtType[] = [
  'Loan',
  'Financing',
  'CreditCard',
  'Installment',
  'Overdraft',
  'Personal',
  'Taxes',
  'Other',
];

export function isValidDebtType(value: unknown): value is DebtType {
  return typeof value === 'string' && ALL_DEBT_TYPES.includes(value as DebtType);
}
