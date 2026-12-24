import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { createSpaceTestApp } from './helpers/space-test-app';
import { assertSpacesTestDatabase } from './helpers/financial-spaces-db';
import { finishBatch, sharedSettlementCase } from './helpers/shared-settlement-case';

assertSpacesTestDatabase(process.env.DATABASE_URL);

describe('spending analysis', () => {
  let f: Awaited<ReturnType<typeof createSpaceTestApp>>;
  let food: string; let transport: string; let groupFood: string; let dining: string;
  const day = (value: string) => new Date(`${value}T00:00:00Z`);

  beforeEach(async () => {
    f = await createSpaceTestApp();
    const category = async (name: string) => (await f.call('post', '/me/taxonomy').send({ kind: 'CATEGORY', name }).expect(201)).body.data.id as string;
    food = await category('My food'); transport = await category('My transport');
    groupFood = (await f.call('post', `/groups/${f.groupId}/taxonomy`).send({ kind: 'CATEGORY', name: 'Group food' }).expect(201)).body.data.id;
    dining = (await f.prisma.taxonomyTerm.findFirstOrThrow({ where: { scope: 'SYSTEM', kind: 'CATEGORY', status: 'ACTIVE', translations: { path: ['en'], not: Prisma.AnyNull } }, orderBy: { systemKey: 'asc' } })).id;
  });
  afterEach(async () => { await f.close(); });

  const overview = async (query: string, actor = 0, status = 200) => (await f.call('get', `/me/analysis?${query}`, actor).expect(status)).body.data;
  const entries = async (query: string, actor = 0, status = 200) => (await f.call('get', `/me/analysis/entries?${query}`, actor).expect(status)).body.data;
  const chest = async (actor = 0, currency = 'TWD') => (await f.call('post', '/me/spaces', actor).send({ name: 'Chest', mode: 'PERSONAL_EXPENSES', currency }).expect(201)).body.data.id as string;
  const groupChest = async (mode = 'SHARED_EXPENSES') => {
    const id = (await f.call('post', `/groups/${f.groupId}/spaces`).send({ name: `Group ${mode}`, mode }).expect(201)).body.data.id as string;
    await f.call('post', `/spaces/${id}/participants`).send({ user_id: f.users[1].id, version: 1 }).expect(201);
    return id;
  };
  const expense = (spaceId: string, on: string, amount: number, categoryId: string, title = 'Item', shares?: [number, number], status: 'ACTIVE' | 'DELETED' = 'ACTIVE') =>
    f.prisma.expenseRecord.create({ data: { spaceId, occurredOn: day(on), amountMinor: BigInt(amount), title, categoryId, status,
      createdById: f.users[0].id, updatedById: f.users[0].id,
      ...(shares ? { sharedPayers: { create: { userId: f.users[0].id, amountMinor: BigInt(amount) } },
        sharedAllocations: { create: shares.map((share, index) => ({ userId: f.users[index].id, amountMinor: BigInt(share) })) } } : {}) } });

  it('counts own expenses and own shares, with the edges of the month, week and year', async () => {
    const own = await chest(); const shared = await groupChest();
    await expense(own, '2024-01-31', 1000, food); await expense(own, '2024-02-01', 2000, food);
    await expense(own, '2024-02-29', 3000, transport); await expense(own, '2024-03-01', 4000, food);
    await expense(own, '2024-02-10', 9999, food, 'Deleted', undefined, 'DELETED');
    await expense(shared, '2024-02-15', 1000, groupFood, 'Dinner', [400, 600]);
    await expense(shared, '2024-02-16', 500, groupFood, 'Not mine', [0, 500]);
    const month = await overview('period=month&anchor=2024-02-20');
    expect(month).toMatchObject({ period: 'month', scope: 'all', currency: 'TWD', currencies: ['TWD'], deduped_count: 0, pools: [],
      range: { start: '2024-02-01', end: '2024-02-29', days_elapsed: 29, current: false, today: expect.any(String) },
      previous_range: { start: '2024-01-01', end: '2024-01-31' }, currency_counts: [{ currency: 'TWD', count: 3 }],
      summary: { total: '5400', personal: '5000', shared: '400', previous_total: '1000', count: 3 } });
    expect(month.categories).toEqual([
      { category_id: transport, name: 'My transport', personal_minor: '3000', shared_minor: '0', previous_minor: '0' },
      { category_id: food, name: 'My food', personal_minor: '2000', shared_minor: '0', previous_minor: '1000' },
      { category_id: groupFood, name: 'Group food', personal_minor: '0', shared_minor: '400', previous_minor: '0' }]);
    expect(month.trend).toHaveLength(6);
    expect(month.trend.slice(-2)).toEqual([{ start: '2024-01-01', amount_minor: '1000' }, { start: '2024-02-01', amount_minor: '5400' }]);
    // Monday 26 February to Sunday 3 March.
    expect((await overview('period=week&anchor=2024-03-03')).summary).toMatchObject({ total: '7000', previous_total: '0' });
    expect((await overview('period=year&anchor=2024-12-31')).summary.total).toBe('10400');
    expect((await overview('period=month&anchor=2024-02-20&scope=personal')).summary).toMatchObject({ total: '5000', shared: '0', count: 2 });
    expect((await overview('period=month&anchor=2024-02-20&scope=shared')).summary).toMatchObject({ total: '400', personal: '0', count: 1 });
    // The other participant sees only their own share, and nothing of this reader's chest.
    expect((await overview('period=month&anchor=2024-02-20', 1)).summary).toMatchObject({ total: '1100', personal: '0', shared: '1100', count: 2 });
    expect((await overview('period=month&anchor=2024-02-20', 3)).summary).toMatchObject({ total: '0', count: 0 });
    // A governor who is not a participant sees nothing.
    expect((await overview('period=month&anchor=2024-02-20', 2)).summary.total).toBe('0');
  });

  it('counts a linked shared expense once, as a share, in the category it resolves to', async () => {
    const own = await chest(); const shared = await groupChest();
    const dinner = await expense(shared, '2024-02-15', 1000, groupFood, 'Dinner', [400, 600]);
    await f.call('post', `/spaces/${own}/personal-references`).send({ request_id: randomUUID(), source_expense_id: dinner.id }).expect(201);
    const all = await overview('period=month&anchor=2024-02-01');
    expect(all).toMatchObject({ summary: { total: '400', personal: '0', shared: '400', count: 1 }, deduped_count: 1 });
    expect(await overview('period=month&anchor=2024-02-01&scope=personal')).toMatchObject({ summary: { total: '0' }, deduped_count: 0 });
    expect((await overview('period=month&anchor=2024-02-01', 1)).deduped_count).toBe(0);
    expect(all.categories.map((line: { category_id: string }) => line.category_id)).toEqual([groupFood]);
  });

  it('merges categories, and lists the entries behind a line', async () => {
    const own = await chest(); const shared = await groupChest();
    await expense(own, '2024-02-02', 2000, food, 'Lunch'); await expense(own, '2024-02-03', 3000, transport, 'Bus');
    const dinner = await expense(shared, '2024-02-15', 1000, dining, 'Dinner', [400, 600]);
    const version = async (id: string) => (await f.prisma.taxonomyTerm.findUniqueOrThrow({ where: { id } })).version;
    const merge = async (from: string, to: string) => f.call('post', `/me/taxonomy/${from}/merge`)
      .send({ version: await version(from), target_id: to, target_version: await version(to) }).expect(200);
    await merge(transport, food); await merge(food, dining);
    const term = await f.prisma.taxonomyTerm.findUniqueOrThrow({ where: { id: dining } });
    const english = (term.translations as Record<string, string>).en;
    const month = await overview('period=month&anchor=2024-02-01&locale=en');
    expect(month.categories).toEqual([{ category_id: dining, name: english, personal_minor: '5000', shared_minor: '400', previous_minor: '0' }]);
    const base = 'period=month&anchor=2024-02-01&currency=TWD&locale=en';
    const list = await entries(`${base}&category_id=${dining}`);
    expect(list).toMatchObject({ category: { id: dining, name: english }, currency: 'TWD', truncated: false });
    expect(list.entries.map((entry: { title: string }) => entry.title)).toEqual(['Dinner', 'Bus', 'Lunch']);
    expect(list.entries[0]).toEqual({ kind: 'SHARED', space_id: shared, expense_id: dinner.id, correction_id: null, occurred_on: '2024-02-15',
      title: 'Dinner', amount_minor: '400', total_minor: '1000' });
    expect(list.entries[1]).toMatchObject({ kind: 'PERSONAL', space_id: own, amount_minor: '3000', total_minor: null });
    expect((await entries(`${base}&scope=shared&category_id=${dining}`)).entries).toHaveLength(1);
    // Without a currency the period's default one is used; the merged id still finds the same line.
    expect((await entries(`period=month&anchor=2024-02-01&category_id=${transport}`)).entries).toHaveLength(3);
    // Another user's private category is not found.
    await entries(`${base}&category_id=${food}`, 1, 404);
  });

  it('adds the parts of every number with detail=2, and nothing without it', async () => {
    const own = await chest(); const shared = await groupChest(); const yen = await chest(0, 'JPY');
    await expense(own, '2024-01-31', 700, food); await expense(own, '2024-02-01', 2000, food); await expense(own, '2024-02-01', 300, dining);
    await expense(own, '2024-02-29', 3000, dining); await expense(own, '2023-11-05', 40, transport); await expense(yen, '2024-02-03', 99, food);
    await expense(shared, '2024-02-15', 1000, groupFood, 'Dinner', [400, 600]);
    const parts = (lines: Array<{ amount_minor: string }>) => lines.reduce((sum, line) => sum + BigInt(line.amount_minor), 0n).toString();
    for (const scope of ['all', 'personal', 'shared']) for (const period of ['week', 'month', 'year']) {
      const query = `period=${period}&anchor=2024-02-15&currency=TWD&scope=${scope}`;
      const plain = await overview(query); const detail = await overview(`${query}&detail=2`);
      expect(Object.keys(plain).sort()).toEqual(['categories', 'currencies', 'currency', 'currency_counts', 'deduped_count', 'period', 'places', 'pools',
        'previous_range', 'range', 'scope', 'summary', 'trend']);
      for (const line of plain.categories) expect(Object.keys(line).sort()).toEqual(['category_id', 'name', 'personal_minor', 'previous_minor', 'shared_minor']);
      for (const item of plain.trend) expect(Object.keys(item).sort()).toEqual(['amount_minor', 'start']);
      // Taking the new fields away gives the old answer, key for key.
      const { days, ...rest } = detail;
      expect({ ...rest, categories: rest.categories.map(({ system_key: _key, ...line }: { system_key: string | null }) => line),
        trend: rest.trend.map(({ categories: _parts, ...item }: { categories: unknown }) => item) }).toEqual(plain);
      for (const item of detail.trend) expect(parts(item.categories)).toBe(item.amount_minor);
      expect(days).toHaveLength({ week: 7, month: 29, year: 0 }[period]!);
      if (period !== 'year') {
        expect(parts(days)).toBe(plain.summary.total);
        expect(days.reduce((sum: number, item: { count: number }) => sum + item.count, 0)).toBe(plain.summary.count);
        expect([days[0].date, days.at(-1).date]).toEqual([plain.range.start, plain.range.end]);
      }
    }
    const month = await overview('period=month&anchor=2024-02-15&currency=TWD&detail=2');
    const system = await f.prisma.taxonomyTerm.findUniqueOrThrow({ where: { id: dining } });
    const keys = Object.fromEntries(month.categories.map((line: { category_id: string; system_key: string | null }) => [line.category_id, line.system_key]));
    expect(keys).toEqual({ [dining]: system.systemKey, [food]: null, [groupFood]: null });
    expect(month.trend[5].categories[0]).toEqual({ category_id: dining, system_key: system.systemKey, amount_minor: '3300' });
    expect(month.trend[2].categories).toEqual([{ category_id: transport, system_key: null, amount_minor: '40' }]);
    expect(month.days[0]).toEqual({ date: '2024-02-01', amount_minor: '2300', count: 2 });
    expect(month.days[14]).toEqual({ date: '2024-02-15', amount_minor: '400', count: 1 });
    // The days to come are listed as well.
    const now = await overview('period=month&detail=2');
    expect(now.days).toHaveLength(Number(now.range.end.slice(8)));
    await overview('period=month&detail=1', 0, 400); await entries(`period=month&detail=2&category_id=${food}`, 0, 400);
  });

  it('keeps currencies apart and counts archived chests', async () => {
    const own = await chest(); const yen = await chest(0, 'JPY');
    await expense(own, '2024-02-02', 20000, food); await expense(yen, '2024-02-02', 5000, food);
    await f.prisma.financialSpace.update({ where: { id: yen }, data: { status: 'ARCHIVED', archivedAt: new Date() } });
    // One record each: 200 dollars against 5,000 yen, so the larger number of units decides.
    expect(await overview('period=month&anchor=2024-02-02')).toMatchObject({ currency: 'JPY', currencies: ['JPY', 'TWD'], summary: { total: '5000' },
      currency_counts: [{ currency: 'JPY', count: 1 }, { currency: 'TWD', count: 1 }] });
    await expense(own, '2024-02-03', 100, food);
    expect((await overview('period=month&anchor=2024-02-02')).currency).toBe('TWD');
    expect((await overview('period=month&anchor=2024-02-02&currency=TWD')).summary.total).toBe('20100');
    await overview('period=month&anchor=2024-02-02&currency=USD', 0, 400);
  });

  it('compares a running period with the same days before, and keeps the trend whole', async () => {
    const own = await chest();
    const { range, previous_range } = await overview('period=year');
    const lastYear = Number(range.today.slice(0, 4)) - 1;
    expect(previous_range).toEqual({ start: `${lastYear}-01-01`, end: `${lastYear}${range.today.slice(4) === '-02-29' ? '-02-28' : range.today.slice(4)}` });
    const after = new Date(day(previous_range.end).getTime() + 86_400_000).toISOString().slice(0, 10);
    await expense(own, range.today, 5000, food); await expense(own, previous_range.end, 300, food); await expense(own, after, 40, food);
    const year = await overview('period=year');
    // On 31 December the day after is in this year already.
    const spill = after.startsWith(String(lastYear)) ? 40 : 0;
    expect(year.summary).toMatchObject({ previous_total: '300' });
    expect(year.categories[0]).toMatchObject({ previous_minor: '300' });
    expect(year.trend[4].amount_minor).toBe(String(300 + spill));
  });

  it('adds signed corrections on their own date, as the shared chest does', async () => {
    const c = await sharedSettlementCase(f);
    const record = (await f.call('post', `${c.root}/shared-expenses`).send(c.expense()).expect(201)).body.data.record;
    const batch = (await f.call('post', `${c.root}/shared-settlements`).send(await c.batchInput()).expect(201)).body.data;
    await finishBatch(f, c.root, batch);
    await f.call('post', `${c.root}/shared-corrections/expenses`).send({ request_id: randomUUID(), source_expense_id: record.id, source_revision: 0,
      occurred_on: c.today, reason: 'Wrong amount', amount_minor: '700', payers: [{ user_id: f.users[0].id, amount_minor: '700' }],
      allocations: [{ user_id: f.users[0].id, amount_minor: '100' }, { user_id: f.users[1].id, amount_minor: '600' }] }).expect(201);
    // Six weeks always hold both days, whatever weekday the test runs on.
    const total = (await overview(`period=week&scope=shared`)).trend.reduce((sum: bigint, item: { amount_minor: string }) => sum + BigInt(item.amount_minor), 0n);
    expect(total).toBe(100n);
    // The correction is on its own day, with its sign, and is not a record of its own.
    const { days } = await overview(`period=month&anchor=${c.today}&scope=shared&detail=2`);
    expect(days.find((item: { date: string }) => item.date === c.today)).toEqual({ date: c.today, amount_minor: '-300', count: 0 });
    const list = await entries(`period=week&anchor=${c.today}&scope=shared&currency=TWD&category_id=${record.category_id}`);
    expect(list.entries[0]).toMatchObject({ occurred_on: c.today, expense_id: record.id, amount_minor: '-300', total_minor: '-300', correction_id: expect.any(String) });
  });

  it('shows own confirmed fund contributions by due date, with their corrections', async () => {
    const fund = await groupChest('POOLED_FUND');
    const pay = async (index: number, on: string, amount: number) => {
      const commitment = await f.prisma.pooledCommitment.create({ data: { spaceId: fund, name: `Plan ${on}`, cadence: 'MONTHLY', startsOn: day(on), generatedThrough: day(on), createdById: f.users[0].id } });
      const occurrence = await f.prisma.pooledContributionOccurrence.create({ data: { commitmentId: commitment.id, participantUserId: f.users[index].id, dueOn: day(on), amountMinor: amount,
        status: 'CONFIRMED', confirmedById: f.users[index].id, confirmedAt: day('2024-03-05') } });
      return f.prisma.pooledContribution.create({ data: { spaceId: fund, occurrenceId: occurrence.id, participantUserId: f.users[index].id, amountMinor: amount, confirmedById: f.users[index].id, confirmedAt: day('2024-03-05') } });
    };
    const mine = await pay(0, '2024-02-05', 2000); const theirs = await pay(1, '2024-02-05', 7000); await pay(0, '2024-03-05', 500);
    for (const [sourceId, amountMinor] of [[mine.id, -300], [theirs.id, -1000]] as const) {
      await f.prisma.pooledCorrection.create({ data: { spaceId: fund, sourceKind: 'CONTRIBUTION', sourceId, amountMinor, occurredOn: day('2024-02-20'), reason: 'Typo', createdById: f.users[0].id } });
    }
    const month = await overview('period=month&anchor=2024-02-01');
    expect(month.pools).toEqual([{ space_id: fund, name: 'Group POOLED_FUND', amount_minor: '1700' }]);
    expect(month.summary.total).toBe('0');
    expect((await overview('period=month&anchor=2024-01-01')).pools).toEqual([{ space_id: fund, name: 'Group POOLED_FUND', amount_minor: '0' }]);
  });

  it('drops a chest the reader has left', async () => {
    const shared = await groupChest();
    await expense(shared, '2024-02-15', 1000, groupFood, 'Dinner', [400, 600]);
    await f.prisma.spaceParticipant.updateMany({ where: { spaceId: shared, userId: f.users[1].id }, data: { effectiveTo: day('2099-01-01') } });
    expect((await overview('period=month&anchor=2024-02-01', 1)).summary.total).toBe('0');
  });

  it('refuses bad input, and writes nothing', async () => {
    await overview('period=day', 0, 400); await overview('period=month&anchor=2024-02-30', 0, 400);
    await overview('period=month&anchor=2999-01-01', 0, 400); await overview('period=month&scope=group', 0, 400);
    await overview('period=month&other=1', 0, 400); await entries('period=month', 0, 400);
    const { summary, range, currency } = await overview('period=month');
    expect({ summary: summary.total, current: range.current, currency }).toEqual({ summary: '0', current: true, currency: 'TWD' });
    expect(await f.prisma.milestone.count({ where: { userId: f.users[0].id } })).toBe(0);
  });
});
