import { DayRate, parseDay, RATE_SCALE } from './day-rates';

/** fawazahmed0/exchange-api, always by date: its `latest` may be days old in a cache. The second address is its own fallback. */
export const RATE_URLS = [
  (day: string) => `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${day}/v1/currencies/twd.min.json`,
  (day: string) => `https://${day}.currency-api.pages.dev/v1/currencies/twd.min.json`,
];
/** The first day the source has (checked 2026-12-25). Nothing earlier can be converted, so nothing earlier is asked for. */
export const FIRST_RATE_DAY = '2024-03-02';

/** TIMEOUT and NETWORK: no answer. REFUSED: an error status. INVALID: an answer we cannot read. */
export type RateFailure = 'TIMEOUT' | 'NETWORK' | 'REFUSED' | 'INVALID';
export class RateSourceError extends Error {
  constructor(readonly reason: RateFailure) { super(reason); }
}

/** Where a day's rates come from. Tests put their own in its place. */
export abstract class RateSource {
  /** False: nothing is ever asked for, only stored rates are used. */
  abstract readonly enabled: boolean;
  /** The rates of `day` (YYYY-MM-DD), or null when nothing was published for it. */
  abstract fetchDay(day: string, timeoutMs: number): Promise<DayRate[] | null>;
}

export class NoRateSource extends RateSource {
  readonly enabled = false;
  async fetchDay(): Promise<never> { throw new RateSourceError('NETWORK'); }
}

/** A request holds a date and nothing else. A day counts as unpublished only when both addresses say so. */
export class FawazRateSource extends RateSource {
  readonly enabled = true;
  constructor(private readonly request: typeof fetch = (...args) => fetch(...args)) { super(); }

  async fetchDay(day: string, timeoutMs: number): Promise<DayRate[] | null> {
    let failure: RateSourceError | null = null;
    for (const url of RATE_URLS) {
      try { const rates = await this.read(url(day), day, timeoutMs); if (rates) return rates; }
      catch (error) { failure = error as RateSourceError; }
    }
    if (failure) throw failure;
    return null;
  }

  private async read(url: string, day: string, timeoutMs: number): Promise<DayRate[] | null> {
    let response: Response; let text: string;
    try {
      response = await this.request(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
      // The body is read under the same timeout.
      text = await response.text();
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      throw new RateSourceError(name === 'TimeoutError' || name === 'AbortError' ? 'TIMEOUT' : 'NETWORK');
    }
    if (response.status === 404) return null;
    if (!response.ok) throw new RateSourceError('REFUSED');
    try { return parseDay(text, day); } catch { throw new RateSourceError('INVALID'); }
  }
}

/** Fixed answers for tests (MIMIC_FX_PROVIDER=fake); no network. January 2025 is slow, so that some of it is still coming when the page is shown; February 2025 fails. */
export class FakeRateSource extends RateSource {
  readonly enabled = true;
  async fetchDay(day: string): Promise<DayRate[]> {
    if (day.startsWith('2025-01')) await new Promise(resolve => setTimeout(resolve, 1500));
    if (day.startsWith('2025-02')) throw new RateSourceError('NETWORK');
    return Object.entries({ USD: '32', JPY: '0.2', EUR: '35' })
      .map(([currency, rate]) => ({ currency, units: BigInt(Math.round(Number(rate) * 1000)) * 10n ** BigInt(RATE_SCALE - 3) }));
  }
}

export function rateSourceFromEnv(env: NodeJS.ProcessEnv): RateSource {
  const choice = env.MIMIC_FX_PROVIDER?.trim();
  if (choice === 'fake') return new FakeRateSource();
  return !choice || choice === 'fawaz' ? new FawazRateSource() : new NoRateSource();
}
