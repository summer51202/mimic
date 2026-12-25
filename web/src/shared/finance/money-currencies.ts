/** The currencies a chest can be created in, and what a main currency can be. The API has the same list (`exchange-rates/currencies.ts`). */
export const MONEY_CURRENCIES = ["TWD", "USD", "JPY", "EUR", "HKD", "CNY", "KRW", "KWD"] as const;
export type MoneyCurrency = (typeof MONEY_CURRENCIES)[number];
export const isMoneyCurrency = (currency: string): currency is MoneyCurrency => MONEY_CURRENCIES.some((item) => item === currency);
