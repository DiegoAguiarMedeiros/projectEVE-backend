export type CardType = 'Credit' | 'Debit' | 'Both';

export const ALL_CARD_TYPES: CardType[] = ['Credit', 'Debit', 'Both'];

export function isValidCardType(value: unknown): value is CardType {
  return typeof value === 'string' && ALL_CARD_TYPES.includes(value as CardType);
}
