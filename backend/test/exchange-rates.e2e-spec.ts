import { randomUUID } from 'crypto';
import { MONEY_CURRENCIES } from '../src/modules/exchange-rates/currencies';
import { DayRate } from '../src/modules/exchange-rates/day-rates';
import { ExchangeRatesService } from '../src/modules/exchange-rates/exchange-rates.service';
import { RateSource, RateSourceError } from '../src/modules/exchange-rates/rate-source';
import { createSpaceTestApp } from './helpers/space-test-app';
import { assertSpacesTestDatabase } from './helpers/financial-spaces-db';

assertSpacesTestDatabase(process.env.DATABASE_URL);

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const board = (rates: Record<string, number>): DayRate[] =>
  Object.entries(rates).map(([currency, rate]) => ({ currency, units: BigInt(Math.round(rate * 1e6)) * 1_000_000n }));

describe('analysis in one currency', () => {
  let f: Awaited<ReturnType<typeof createSpaceTestApp>>;
  let food: string; let groupFood: string;
  /** Never the network: `boards` is all there is. */
  const boards: Record<string, DayRate[] | null | RateSourceError> = {};
  let asked: string[] = [];

  beforeEach(async () => {
    f = await createSpaceTestApp();
    await f.prisma.exchangeRate.deleteMany(); await f.prisma.exchangeRateDay.deleteMany();
    asked = []; for (const key of Object.keys(boards)) delete boards[key];
    const source = f.app.get(RateSource);
    Object.assign(source, { enabled: true });
    jest.spyOn(source, 'fetchDay').mockImplementation((async (on: string) => {
      asked.push(on);
      await new Promise(resolve => setTimeout(resolve, 5));
      const found = boards[on] ?? null;
      if (found instanceof RateSourceError) throw found;
      return found;
    }) as never);
    food = (await f.call('post', '/me/taxonomy').send({ kind: 'CATEGORY', name: 'My food' }).expect(201)).body.data.id;
    groupFood = (await f.call('post', `/groups/${f.groupId}/taxonomy`).send({ kind: 'CATEGORY', name: 'Group food' }).expect(201)).body.data.id;
  });
  afterEach(async () => { await f.prisma.exchangeRate.deleteMany(); await f.prisma.exchangeRateDay.deleteMany(); await f.close(); });

  const overview = async (query: string, status = 200) => (await f.call('get', `/me/analysis?${query}`).expect(status)).body.data;
  const converted = (query = 'period=month&anchor=2025-02-20') => overview(`${query}&detail=2&currency=CONVERTED`);
  const chest = async (currency: string) => (await f.call('post', '/me/spaces').send({ name: `${currency} chest`, mode: 'PERSONAL_EXPENSES', currency }).expect(201)).body.data.id as string;
  const groupChest = async (currency: string, mode = 'SHARED_EXPENSES') => {
    const id = (await f.call('post', `/groups/${f.groupId}/spaces`).send({ name: `${currency} ${mode}`, mode, currency }).expect(201)).body.data.id as string;
    await f.call('post', `/spaces/${id}/participants`).send({ user_id: f.users[1].id, version: 1 }).expect(201);
    return id;
  };
  const expense = (spaceId: string, on: string, amount: number, title = 'Item', shares?: [number, number]) =>
    f.prisma.expenseRecord.create({ data: { spaceId, occurredOn: day(on), amountMinor: BigInt(amount), title, categoryId: shares ? groupFood : food,
      createdById: f.users[0].id, updatedById: f.users[0].id,
      ...(shares ? { sharedPayers: { create: { userId: f.users[0].id, amountMinor: BigInt(amount) } },
        sharedAllocations: { create: shares.map((share, index) => ({ userId: f.users[index].id, amountMinor: BigInt(share) })) } } : {}) } });

  /** Personal, shared and pooled money in three currencies (and dinars, which have no rate that day). */
  async function mixed() {
    // 15 February has rates, the days after it have none; January's are others.
    boards['2025-02-15'] = board({ USD: 31.225, JPY: 0.2001 }); boards['2025-01-10'] = board({ USD: 30, JPY: 0.21 });
    const [own, dollars, dinars, shared, fund] = [await chest('TWD'), await chest('USD'), await chest('KWD'), await groupChest('JPY'), await groupChest('USD', 'POOLED_FUND')];
    await expense(own, '2025-02-02', 10000, 'Lunch'); await expense(dollars, '2025-02-15', 1000, 'Lunch'); await expense(dollars, '2025-02-18', 333, 'Taxi');
    await expense(dinars, '2025-02-15', 5000, 'Dates'); await expense(shared, '2025-02-16', 3001, 'Ramen', [1001, 2000]);
    await expense(dollars, '2025-01-10', 200, 'Coffee');
    const commitment = await f.prisma.pooledCommitment.create({ data: { spaceId: fund, name: 'Plan', cadence: 'MONTHLY', startsOn: day('2025-02-15'), generatedThrough: day('2025-02-15'), createdById: f.users[0].id } });
    const occurrence = await f.prisma.pooledContributionOccurrence.create({ data: { commitmentId: commitment.id, participantUserId: f.users[0].id, dueOn: day('2025-02-15'), amountMinor: 2000,
      status: 'CONFIRMED', confirmedById: f.users[0].id, confirmedAt: day('2025-02-15') } });
    await f.prisma.pooledContribution.create({ data: { spaceId: fund, occurrenceId: occurrence.id, participantUserId: f.users[0].id, amountMinor: 2000, confirmedById: f.users[0].id, confirmedAt: day('2025-02-15') } });
    return { own, dollars, dinars, shared, fund };
  }

  it('adds personal, shared and pooled money in three currencies as done by hand', async () => {
    const { fund } = await mixed();
    const data = await converted();
    // 100.00 + 10 × 31.225 + 3.33 × 31.225 = 103.97925 → 103.98; shared 1,001 × 0.2001 = 200.3001 → 200.30
    expect(data).toMatchObject({ currency: 'TWD', currencies: ['JPY', 'KWD', 'TWD', 'USD'],
      summary: { personal: String(10000 + 31225 + 10398), shared: '20030', total: String(10000 + 31225 + 10398 + 20030), previous_total: '6000', count: 4 },
      currency_counts: [{ currency: 'JPY', count: 1 }, { currency: 'KWD', count: 1 }, { currency: 'TWD', count: 1 }, { currency: 'USD', count: 2 }],
      pools: [{ space_id: fund, name: 'USD POOLED_FUND', amount_minor: '62450' }] });
    expect(data.conversion).toEqual({ approximate: true, main_currency: 'TWD', source: 'FAWAZ', converted_count: 4, pending_dates: 0,
      unconverted: { count: 1, by_currency: [{ currency: 'KWD', amount: '5000' }] }, oldest_rate_date: '2025-02-15', newest_rate_date: '2025-02-15' });
    expect(data.categories.map((line: Record<string, string>) => [line.name, line.personal_minor, line.shared_minor, line.previous_minor]))
      .toEqual([['My food', '51623', '0', '6000'], ['Group food', '0', '20030', '0']]);
    expect(data.trend.slice(-2).map((item: { amount_minor: string }) => item.amount_minor)).toEqual(['6000', '71653']);
    expect(data.places.map((place: { name: string; amount_minor: string }) => [place.name, place.amount_minor])).toEqual([['Lunch', '41225'], ['Ramen', '20030'], ['Taxi', '10398']]);
    const filled = data.days.filter((item: { count: number }) => item.count).map((item: { date: string; amount_minor: string }) => [item.date.slice(8), item.amount_minor]);
    expect(filled).toEqual([['02', '10000'], ['15', '31225'], ['16', '20030'], ['18', '10398']]);
    expect((await converted('period=month&anchor=2025-02-20&scope=shared')).summary).toMatchObject({ total: '20030', personal: '0', count: 1 });
    // Nothing converted is stored.
    expect(await f.prisma.expenseRecord.count({ where: { createdById: f.users[0].id } })).toBe(6);
  });

  it('follows the main currency, through TWD', async () => {
    await mixed();
    expect((await f.call('get', '/me/preferences/money').expect(200)).body).toEqual({ data: { main_currency: 'TWD' } });
    expect((await f.call('patch', '/me/preferences/money').send({ main_currency: 'USD' }).expect(200)).body).toEqual({ data: { main_currency: 'USD' } });
    boards['2025-02-02'] = board({ USD: 31 });
    const data = await converted();
    // 100 / 31 = 3.2258; dollars stay as they are; 1,001 × 0.2001 / 31.225 = 6.4147
    expect(data.summary).toMatchObject({ personal: String(323 + 1000 + 333), shared: '641', previous_total: '200' });
    expect(data.conversion).toMatchObject({ main_currency: 'USD', converted_count: 2, oldest_rate_date: '2025-02-02', newest_rate_date: '2025-02-15' });
  });

  it('lists the entries behind a line in their own currency, with the converted amount beside it', async () => {
    await mixed(); await converted();
    const before = asked.length;
    const list = (await f.call('get', `/me/analysis/entries?period=month&anchor=2025-02-20&detail=2&currency=CONVERTED&category_id=${food}`).expect(200)).body.data;
    expect(list.currency).toBe('TWD');
    expect(list.entries.map((entry: Record<string, unknown>) => [entry.title, entry.currency, entry.amount_minor, entry.converted_minor])).toEqual([
      ['Taxi', 'USD', '333', '10398'], ...list.entries.slice(1, 3).map((entry: Record<string, unknown>) => entry.title === 'Dates' ? ['Dates', 'KWD', '5000', null] : ['Lunch', 'USD', '1000', '31225']),
      ['Lunch', 'TWD', '10000', null]]);
    expect(list.conversion).toMatchObject({ converted_count: 2, unconverted: { count: 1 } });
    expect(asked).toHaveLength(before);
    // One currency with detail=2 keeps the old shape.
    const plain = (await f.call('get', `/me/analysis/entries?period=month&anchor=2025-02-20&detail=2&currency=USD&category_id=${food}`).expect(200)).body.data;
    expect(Object.keys(plain).sort()).toEqual(['category', 'currency', 'entries', 'truncated']);
    expect(Object.keys(plain.entries[0]).sort()).toEqual(['amount_minor', 'correction_id', 'expense_id', 'kind', 'occurred_on', 'space_id', 'title', 'total_minor']);
    await f.call('get', `/me/analysis/entries?period=month&anchor=2025-02-20&currency=CONVERTED&category_id=${food}`).expect(400);
  });

  it('asks once for every day, an empty one too, also when requests come together', async () => {
    await mixed();
    const answers = await Promise.all([converted(), converted(), converted(), converted()]);
    expect(new Set(answers.map(answer => answer.summary.total)).size).toBe(1);
    expect(asked).toEqual([...new Set(asked)]);
    // Back from Sunday the 18th over the days without rates.
    expect(asked).toEqual(expect.arrayContaining(['2025-02-15', '2025-02-16', '2025-02-17', '2025-02-18', '2025-01-10']));
    expect(await f.prisma.exchangeRateDay.count({ where: { open: false } })).toBe(3);
    const before = asked.length; await converted();
    expect(asked).toHaveLength(before);
  });

  it('is complete at once for a month, and then never changes', async () => {
    await chest('TWD'); const dollars = await chest('USD');
    for (let on = 1; on <= 28; on += 1) {
      const date = `2025-02-${String(on).padStart(2, '0')}`;
      boards[date] = board({ USD: 30 + on / 100 }); await expense(dollars, date, 100);
    }
    const first = await converted();
    expect(asked).toHaveLength(28);
    expect(first.conversion).toMatchObject({ converted_count: 28, pending_dates: 0, unconverted: { count: 0, by_currency: [] } });
    // The source changing its mind changes nothing here.
    for (const date of Object.keys(boards)) boards[date] = board({ USD: 99 });
    expect([await converted(), await converted()]).toEqual([first, first]);
    expect(asked).toHaveLength(28);
    expect(first.summary.total).toBe(String(Array.from({ length: 28 }, (_, index) => 3001 + index).reduce((sum, value) => sum + value)));
  });

  it('works without rates, and leaves the source alone after a failure', async () => {
    await mixed();
    boards['2025-02-18'] = boards['2025-02-15'] = boards['2025-02-16'] = boards['2025-01-10'] = new RateSourceError('REFUSED');
    const data = await converted();
    expect(asked).toHaveLength(4);
    expect(data.summary).toMatchObject({ total: '10000', count: 1 });
    expect(data.conversion).toMatchObject({ converted_count: 0, oldest_rate_date: null, unconverted: { count: 5, by_currency: [
      { currency: 'JPY', amount: '1001' }, { currency: 'KWD', amount: '5000' }, { currency: 'USD', amount: '3333' }] } });
    expect(data.conversion.pending_dates).toBe(4);
    expect((await converted()).conversion.pending_dates).toBe(4);
    expect(asked).toHaveLength(4);
  });

  it('looks for the rates of today again after an hour, and for no day still to come', async () => {
    const rates = f.app.get(ExchangeRatesService);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
    const tomorrow = new Date(day(today).getTime() + 86_400_000).toISOString().slice(0, 10);
    const need = [[{ currency: 'USD', day: today }, { currency: 'USD', day: tomorrow }]];
    boards[new Date(day(today).getTime() - 86_400_000).toISOString().slice(0, 10)] = board({ USD: 31 });
    expect(await rates.ensure(need, 'TWD', 31)).toBe(0); await rates.ensure(need, 'TWD', 31);
    expect(asked).toHaveLength(2);
    await f.prisma.exchangeRateDay.update({ where: { rateDate: day(today) }, data: { fetchedAt: new Date(Date.now() - 61 * 60_000) } });
    boards[today] = board({ USD: 32 });
    await rates.ensure(need, 'TWD', 31); await rates.ensure(need, 'TWD', 31);
    expect(asked).toHaveLength(3);
    expect((await f.prisma.exchangeRate.findMany({ orderBy: { rateDate: 'asc' } })).map(row => row.twdPerUnit.toString())).toEqual(['31', '32']);
  });

  it('is only offered where it makes sense, and changes nothing else', async () => {
    const own = await chest('TWD'); await expense(own, '2025-02-02', 10000);
    const month = 'period=month&anchor=2025-02-20';
    // One currency: nothing to convert.
    await overview(`${month}&detail=2&currency=CONVERTED`, 400);
    await chest('USD');
    await overview(`${month}&currency=CONVERTED`, 400);
    const plain = await overview(`${month}&detail=2`);
    expect(plain.currency).toBe('TWD'); expect(plain).not.toHaveProperty('conversion');
    expect(Object.keys(await converted()).filter(key => !(key in plain))).toEqual(['conversion']);
    expect(asked).toEqual([]);
    expect((await f.call('get', '/me').expect(200)).body.data).not.toHaveProperty('main_currency');
  });

  it('takes the currencies a chest can have as the main one', async () => {
    expect(MONEY_CURRENCIES).toHaveLength(8);
    for (const main_currency of MONEY_CURRENCIES) await f.call('patch', '/me/preferences/money').send({ main_currency }).expect(200);
    for (const body of [{ main_currency: 'ZAR' }, { main_currency: 'twd' }, { main_currency: null }, {}, { main_currency: 'TWD', id: randomUUID() }]) {
      await f.call('patch', '/me/preferences/money').send(body).expect(400);
    }
    expect((await f.call('get', '/me/preferences/money').expect(200)).body.data).toEqual({ main_currency: 'KWD' });
  });

  it('chooses the currency itself when it is told what the reader prefers', async () => {
    const { dollars } = await mixed();
    const at = async (prefer: string, anchor = '2025-02-20') => { const data = await overview(`period=month&anchor=${anchor}&detail=2&prefer=${prefer}`); return data.conversion ? 'CONVERTED' : data.currency; };
    expect(await at('AUTO')).toBe('CONVERTED');
    expect(await at('CONVERTED')).toBe('CONVERTED');
    expect(await at('JPY')).toBe('JPY');
    expect(await at('EUR')).toBe('CONVERTED');
    // January has dollars only.
    expect(await at('AUTO', '2025-01-20')).toBe('USD');
    expect(await at('TWD', '2025-01-20')).toBe('USD');
    expect(await at('CONVERTED', '2025-01-20')).toBe('CONVERTED');
    // The same answer as when asked for by name.
    expect(await overview('period=month&anchor=2025-02-20&detail=2&prefer=AUTO')).toEqual(await converted());
    await overview('period=month&anchor=2025-02-20&detail=2&prefer=jpy', 400);
    // Without `prefer`, or without `detail=2`, nothing is converted unasked.
    const plain = await overview('period=month&anchor=2025-02-20'); const detailed = await overview('period=month&anchor=2025-02-20&detail=2');
    expect(await overview('period=month&anchor=2025-02-20&prefer=AUTO')).toEqual(plain);
    expect(plain).not.toHaveProperty('conversion'); expect(detailed).not.toHaveProperty('conversion'); expect(detailed.trend[5]).not.toHaveProperty('unconverted_count');
    // Before the first day with rates there is nothing to convert with.
    await expense(dollars, '2024-01-10', 100); await expense(await chest('EUR'), '2024-01-11', 100);
    expect(await at('AUTO', '2024-01-20')).not.toBe('CONVERTED');
  });

  it('counts what each earlier period leaves out', async () => {
    const { dinars } = await mixed(); await expense(dinars, '2025-01-10', 100); await expense(dinars, '2025-01-11', 100);
    expect((await converted()).trend.map((item: { unconverted_count: number }) => item.unconverted_count)).toEqual([0, 0, 0, 0, 2, 1]);
  });
});
