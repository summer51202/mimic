import { readFileSync } from 'fs';
import { join } from 'path';
import { MONEY_CURRENCIES } from './currencies';
import { parseDay } from './day-rates';
import { FawazRateSource, NoRateSource, rateSourceFromEnv } from './rate-source';

const day = '2026-02-26';
const real = readFileSync(join(__dirname, 'fixtures', `twd-${day}.json`), 'utf8');
const body = (twd: unknown, date: unknown = day) => JSON.stringify({ date, twd });
const units = (text: string, currency: string) => parseDay(text, day).find(rate => rate.currency === currency)?.units;

describe('one day of rates', () => {
  it('turns a real answer round, and keeps only money in use', () => {
    const rates = parseDay(real, day); const names = rates.map(rate => rate.currency);
    expect(Number(units(real, 'USD')) / 1e12).toBeCloseTo(31.3, 0);
    expect(Number(units(real, 'JPY')) / 1e12).toBeCloseTo(0.2, 2);
    expect(names).toEqual(expect.arrayContaining([...MONEY_CURRENCIES.filter(code => code !== 'TWD'), 'ZAR', 'VND', 'XOF']));
    for (const code of ['TWD', 'BTC', 'ETH', 'ADA', 'SOL', 'XAU', 'XAG', 'XDR', 'DEM', 'HRK']) expect(names).not.toContain(code);
    expect(names.length).toBeGreaterThan(140);
    expect(rates.every(rate => rate.units > 0n)).toBe(true);
  });

  it('is exact for large and small currencies', () => {
    expect(units(body({ usd: 0.03125, irr: 61437.8 }), 'USD')).toBe(32_000_000_000_000n);
    expect(units(body({ irr: 61437.8 }), 'IRR')).toBe(16_276_624n);
  });

  it('leaves out what is not a positive number', () => {
    expect(parseDay('{"date":"2026-02-26","twd":{"usd":0.03125,"jpy":0,"eur":-1,"gbp":"0.02","cad":null,"chf":1e999,"btc":1,"USD":5}}', day)).toEqual([{ currency: 'USD', units: 32_000_000_000_000n }]);
  });

  it.each([['nothing', 'null'], ['a page', '<html>'], ['no rates', '{"date":"2026-02-26"}'], ['no date', '{"twd":{"usd":1}}'], ['another day', body({ usd: 1 }, '2026-02-25')],
    ['no usable rate', body({ btc: 1, usd: 0 })], ['rates of another shape', body(null)]])('refuses %s', (_name, text) => {
    expect(() => parseDay(text, day)).toThrow();
  });
});

describe('the two addresses', () => {
  const answer = (status: number, text = '') => () => Promise.resolve(new Response(text, { status }));
  const source = (...answers: Array<() => Promise<Response>>) => {
    const left = [...answers];
    const request = jest.fn((_url: string, _options: RequestInit) => left.shift()!());
    return { request, fetch: () => new FawazRateSource(request as unknown as typeof fetch).fetchDay(day, 4000) };
  };
  const fine = answer(200, real); const down = () => Promise.reject(new TypeError('fetch failed'));

  it('asks by date and sends nothing else', async () => {
    const { request, fetch } = source(fine);
    expect((await fetch())!.length).toBeGreaterThan(140);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2026-02-26/v1/currencies/twd.min.json');
    expect(Object.keys(request.mock.calls[0][1]).sort()).toEqual(['headers', 'signal']);
  });

  it.each([['is down', down], ['answers 503', answer(503)], ['answers 404', answer(404)], ['answers nonsense', answer(200, '<html>')]])('uses the second when the first %s', async (_name, first) => {
    const { request, fetch } = source(first, fine);
    expect(await fetch()).toEqual(parseDay(real, day));
    expect(request.mock.calls[1][0]).toBe('https://2026-02-26.currency-api.pages.dev/v1/currencies/twd.min.json');
  });

  it('believes that a day is empty only when both say so', async () => {
    expect(await source(answer(404), answer(404)).fetch()).toBeNull();
    await expect(source(answer(404), down).fetch()).rejects.toMatchObject({ reason: 'NETWORK' });
    await expect(source(answer(503), answer(404)).fetch()).rejects.toMatchObject({ reason: 'REFUSED' });
    await expect(source(down, () => Promise.reject(Object.assign(new Error(), { name: 'TimeoutError' }))).fetch()).rejects.toMatchObject({ reason: 'TIMEOUT' });
    await expect(source(down, answer(200, '{}')).fetch()).rejects.toMatchObject({ reason: 'INVALID' });
  });

  it('is on unless switched off', () => {
    expect(rateSourceFromEnv({})).toBeInstanceOf(FawazRateSource);
    expect(rateSourceFromEnv({ MIMIC_FX_PROVIDER: 'fawaz' })).toBeInstanceOf(FawazRateSource);
    expect(rateSourceFromEnv({ MIMIC_FX_PROVIDER: 'off' })).toBeInstanceOf(NoRateSource);
    expect(rateSourceFromEnv({ MIMIC_FX_PROVIDER: 'fake' }).enabled).toBe(true);
  });
});
