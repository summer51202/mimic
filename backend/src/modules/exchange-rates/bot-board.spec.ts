import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseBoard } from './bot-board';
import { BotRateSource, NoRateSource, rateSourceFromEnv } from './rate-source';

const csv = readFileSync(join(__dirname, 'fixtures', 'bot-2026-02-26.csv'), 'utf8');
const lines = csv.trimEnd().split(/\r?\n/);
const board = (...rows: string[]) => [lines[0], ...rows].join('\r\n');
const usd = lines[1];

describe('the bank board', () => {
  it('reads all 19 currencies, the middle of spot buying and selling, cash where there is no spot', () => {
    const rates = Object.fromEntries(parseBoard(csv).map(rate => [rate.currency, [rate.units.toString(), rate.source]]));
    expect(Object.keys(rates)).toHaveLength(19);
    // (31.175 + 31.275) / 2, (0.19810 + 0.20210) / 2
    expect(rates.USD).toEqual(['3122500000', 'BOT_SPOT_MID']);
    expect(rates.JPY).toEqual(['20010000', 'BOT_SPOT_MID']);
    // No cash price does not matter: (1.926 + 2.006) / 2
    expect(rates.ZAR).toEqual(['196600000', 'BOT_SPOT_MID']);
    // Cash only: (0.02013 + 0.02403) / 2, (0.00097 + 0.00138) / 2
    expect(rates.KRW).toEqual(['2208000', 'BOT_CASH_MID']);
    expect(rates.VND).toEqual(['117500', 'BOT_CASH_MID']);
  });

  it('leaves out a currency without any price, and one the bank adds later', () => {
    const none = usd.replace(/\d+\.\d+/g, '0.00000');
    expect(parseBoard(board(none, lines[2])).map(rate => rate.currency)).toEqual(['HKD']);
    expect(parseBoard(board(usd, usd.replace('USD', 'XYZ'))).map(rate => rate.currency)).toEqual(['USD']);
  });

  it.each([
    ['nothing', ''], ['the header only', lines[0]], ['a page', '<!DOCTYPE html><html></html>'],
    ['another header', csv.replace('即期', '現鈔')], ['a missing column', board(usd.replace('31.17500,', ''))],
    ['an extra column', board(`${usd}1,`)], ['a bad code', board(usd.replace('USD', 'usd'))], ['a bad number', board(usd.replace('31.17500', '-31.1'))],
    ['a word', board(usd.replace('31.17500', '-'))], ['swapped sides', board(usd.replace('本行買入', '本行賣出'))],
    ['a currency twice', board(usd, usd)], ['no price at all', board(usd.replace(/\d+\.\d+/g, '0.00000'))],
  ])('throws away a board with %s', (_name, text) => { expect(() => parseBoard(text)).toThrow('BOT_BOARD_INVALID'); });
});

describe('asking the bank', () => {
  const answer = (body: string, type = 'text/csv', status = 200, name = 'ExchangeRate@202602261601.csv') =>
    jest.fn(async (..._args: Parameters<typeof fetch>) => new Response(body, { status, headers: { 'content-type': type, 'content-disposition': `attachment; filename="${name}"` } }));
  const ask = (request: jest.Mock, day = '2026-02-26') => new BotRateSource(request as unknown as typeof fetch).fetchDay(day, 1000);

  it('sends a date and nothing else', async () => {
    const request = answer(csv);
    expect(await ask(request)).toHaveLength(19);
    expect(request.mock.calls).toEqual([['https://rate.bot.com.tw/xrt/flcsv/0/2026-02-26', { signal: expect.any(AbortSignal), headers: { accept: 'text/csv' } }]]);
  });
  it('knows a day without a board', async () => {
    expect(await ask(answer('\uFEFF很抱歉，本次查詢找不到任何一筆資料！', 'text/plain', 200, 'XRT.csv'), '2026-02-28')).toBeNull();
    // A board of another day is not this day's.
    expect(await ask(answer(csv), '2026-02-27')).toBeNull();
  });
  it('tells failures apart', async () => {
    await expect(ask(answer('<!DOCTYPE html><title>Challenge Validation</title>', 'text/html'))).rejects.toMatchObject({ reason: 'REFUSED' });
    await expect(ask(answer(csv, 'text/csv', 503))).rejects.toMatchObject({ reason: 'REFUSED' });
    await expect(ask(answer('oops'))).rejects.toMatchObject({ reason: 'INVALID' });
    await expect(ask(jest.fn().mockRejectedValue(new TypeError('fetch failed')))).rejects.toMatchObject({ reason: 'NETWORK' });
    await expect(ask(jest.fn().mockRejectedValue(new DOMException('late', 'TimeoutError')))).rejects.toMatchObject({ reason: 'TIMEOUT' });
  });
  it('is chosen by the environment', () => {
    expect(rateSourceFromEnv({})).toBeInstanceOf(BotRateSource);
    expect(rateSourceFromEnv({ MIMIC_FX_PROVIDER: 'bot' })).toBeInstanceOf(BotRateSource);
    for (const value of ['off', 'other']) expect(rateSourceFromEnv({ MIMIC_FX_PROVIDER: value })).toBeInstanceOf(NoRateSource);
  });
});
