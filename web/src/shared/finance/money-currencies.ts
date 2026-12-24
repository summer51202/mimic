/** What a main currency can be: TWD and the 19 currencies on the Bank of Taiwan's board. */
export const MONEY_CURRENCIES = ["TWD", "USD", "HKD", "GBP", "AUD", "CAD", "SGD", "CHF", "JPY", "ZAR", "SEK", "NZD", "THB", "PHP", "IDR",
  "EUR", "KRW", "VND", "MYR", "CNY"] as const;
export type MoneyCurrency = (typeof MONEY_CURRENCIES)[number];
export const isMoneyCurrency = (currency: string): currency is MoneyCurrency => MONEY_CURRENCIES.some((item) => item === currency);
