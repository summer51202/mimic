import { BOARD_CURRENCIES } from './currencies';

export type RateSource = 'BOT_SPOT_MID' | 'BOT_CASH_MID';
/** `units` is TWD for one unit of the currency, times 10^RATE_SCALE. */
export interface BoardRate { currency: string; units: bigint; source: RateSource }
export const RATE_SCALE = 8;

const HEADER = ['幣別', '匯率', '現金', '即期'];
// Columns: currency, "buying", cash, spot, seven forwards, "selling", cash, spot, seven forwards. Data lines end with a comma.
const [BUYING, BUY_CASH, BUY_SPOT, SELLING, SELL_CASH, SELL_SPOT, COLUMNS] = [1, 2, 3, 11, 12, 13, 21];

function units(text: string): bigint {
  const match = /^(\d{1,9})(?:\.(\d{1,7}))?$/.exec(text);
  if (!match) throw new Error('BOT_BOARD_INVALID');
  return BigInt(match[1] + (match[2] ?? '').padEnd(RATE_SCALE, '0'));
}

/**
 * One day of the Bank of Taiwan's board (https://rate.bot.com.tw/xrt/flcsv/0/YYYY-MM-DD). A currency without a price is 0
 * there: no spot price means the cash one is used, and without either the currency is left out. Any line that does not
 * look as expected throws away the whole board.
 */
export function parseBoard(csv: string): BoardRate[] {
  const [header, ...lines] = csv.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/).map(line => line.split(','));
  if (header.length !== COLUMNS || HEADER.some((name, index) => header[index] !== name) || !lines.length) throw new Error('BOT_BOARD_INVALID');
  const rates = new Map<string, BoardRate>();
  for (const cells of lines) {
    const complete = cells.length === COLUMNS || (cells.length === COLUMNS + 1 && cells[COLUMNS] === '');
    const currency = cells[0];
    if (!complete || !/^[A-Z]{3}$/.test(currency) || cells[BUYING] !== '本行買入' || cells[SELLING] !== '本行賣出' || rates.has(currency)) throw new Error('BOT_BOARD_INVALID');
    const middle = (buy: number, sell: number) => {
      const [low, high] = [units(cells[buy]), units(cells[sell])];
      return low > 0n && high > 0n ? (low + high) / 2n : null;
    };
    const spot = middle(BUY_SPOT, SELL_SPOT); const cash = middle(BUY_CASH, SELL_CASH);
    if (!(BOARD_CURRENCIES as readonly string[]).includes(currency)) continue;
    if (spot !== null) rates.set(currency, { currency, units: spot, source: 'BOT_SPOT_MID' });
    else if (cash !== null) rates.set(currency, { currency, units: cash, source: 'BOT_CASH_MID' });
  }
  if (!rates.size) throw new Error('BOT_BOARD_INVALID');
  return [...rates.values()];
}
