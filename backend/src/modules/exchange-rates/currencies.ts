/** The currencies on the Bank of Taiwan's board. */
export const BOARD_CURRENCIES = ['USD', 'HKD', 'GBP', 'AUD', 'CAD', 'SGD', 'CHF', 'JPY', 'ZAR', 'SEK', 'NZD', 'THB', 'PHP', 'IDR',
  'EUR', 'KRW', 'VND', 'MYR', 'CNY'] as const;
/** What a main currency can be: the board, and TWD itself. */
export const MONEY_CURRENCIES = ['TWD', ...BOARD_CURRENCIES] as const;
export const isMoneyCurrency = (currency: string) => (MONEY_CURRENCIES as readonly string[]).includes(currency);
