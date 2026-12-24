import { BoardRate, parseBoard } from './bot-board';

export const BOT_URL = 'https://rate.bot.com.tw/xrt/flcsv/0/';
/** TIMEOUT and NETWORK: no answer. REFUSED: an error status or the bank's bot check. INVALID: an answer we cannot read. */
export type RateFailure = 'TIMEOUT' | 'NETWORK' | 'REFUSED' | 'INVALID';
export class RateSourceError extends Error {
  constructor(readonly reason: RateFailure) { super(reason); }
}

/** Where a day's board comes from. Tests put their own in its place. */
export abstract class RateSource {
  /** False: nothing is ever asked for, only stored rates are used. */
  abstract readonly enabled: boolean;
  /** The board of `day` (YYYY-MM-DD), or null when the bank had none. */
  abstract fetchDay(day: string, timeoutMs: number): Promise<BoardRate[] | null>;
}

export class NoRateSource extends RateSource {
  readonly enabled = false;
  async fetchDay(): Promise<never> { throw new RateSourceError('NETWORK'); }
}

/**
 * The bank's public download. The request holds a date and nothing else. A day without a board answers 200 with a line of
 * plain text; requests sent at the same time answer 200 with an HTML bot check, which is taken as a refusal.
 */
export class BotRateSource extends RateSource {
  readonly enabled = true;
  constructor(private readonly request: typeof fetch = (...args) => fetch(...args)) { super(); }

  async fetchDay(day: string, timeoutMs: number): Promise<BoardRate[] | null> {
    let response: Response; let text: string;
    try {
      response = await this.request(`${BOT_URL}${day}`, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'text/csv' } });
      // The body is read under the same timeout.
      text = await response.text();
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      throw new RateSourceError(name === 'TimeoutError' || name === 'AbortError' ? 'TIMEOUT' : 'NETWORK');
    }
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || /html/i.test(type)) throw new RateSourceError('REFUSED');
    if (/^\uFEFF?很抱歉，本次查詢找不到任何一筆資料/.test(text)) return null;
    // The file is named after the board's own time: ExchangeRate@202602261601.csv. Another day's board is not this day's.
    const named = /ExchangeRate@(\d{8})/.exec(response.headers.get('content-disposition') ?? '')?.[1];
    if (named && named !== day.replaceAll('-', '')) return null;
    try { return parseBoard(text); } catch { throw new RateSourceError('INVALID'); }
  }
}

export function rateSourceFromEnv(env: NodeJS.ProcessEnv): RateSource {
  const choice = env.MIMIC_FX_PROVIDER?.trim();
  return !choice || choice === 'bot' ? new BotRateSource() : new NoRateSource();
}
