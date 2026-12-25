import { randomUUID } from 'crypto';
import { createSpaceTestApp } from './helpers/space-test-app';
import { LlmService } from '../src/modules/llm/llm.service';
import { CATEGORY_CATALOG } from '../src/modules/taxonomy/system-taxonomy';

// docs/superpowers/specs/2026-12-25-phase-shared-text-entry-design.md §2, §3, with the fake provider. All texts are made up.
const category = (key: string) => CATEGORY_CATALOG.find(term => term.systemKey === `category.${key}`)!.id;
const taipeiDay = (offset = 0) => new Date(Date.now() + 8 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

describe('shared expenses from a sentence', () => {
  let f: Awaited<ReturnType<typeof createSpaceTestApp>>;
  let spaceId: string;
  const group = async (mode: string) => (await f.call('post', `/groups/${f.groupId}/spaces`).send({ name: 'Box', mode, timezone: 'Asia/Taipei' }).expect(201)).body.data.id as string;
  beforeAll(async () => { f = await createSpaceTestApp(); });
  beforeEach(async () => {
    process.env.MIMIC_LLM_PROVIDER = 'fake';
    await f.prisma.aiUsageDay.deleteMany({ where: { userId: { in: f.users.map(user => user.id) } } });
    spaceId = await group('SHARED_EXPENSES');
    await f.call('post', `/spaces/${spaceId}/participants`).send({ user_id: f.users[1].id, version: 1 }).expect(201);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => { if (f) await f.close(); });
  const parse = (text: string, requestId = randomUUID(), actor = 0, box = spaceId) =>
    f.call('post', `/spaces/${box}/shared-expenses/parse-text`, actor).send({ request_id: requestId, text });
  const status = (actor = 0, box = spaceId) => f.call('get', `/spaces/${box}/shared-expenses/ai-status`, actor);

  it('reads one expense without writing it', async () => {
    expect((await parse('今天全聯牛奶 95 雞蛋 120').expect(200)).body.data).toEqual({ entry_count: 1,
      entry: { title: '全聯牛奶 雞蛋', occurred_on: taipeiDay(), amount_minor: '21500', amount_parts_minor: ['9500', '12000'],
        category_id: category('household'), category_source: 'KEYWORD', flags: [] },
      payer: { status: 'DEFAULT_ME', user_id: f.users[0].id, text: null }, usage: { used: 1, limit: 20 } });
    expect((await parse('小木盒 300').expect(200)).body.data.entry).toMatchObject({ category_id: category('food'), category_source: 'AI', flags: ['DATE_ASSUMED'] });
    expect((await parse('不明物 40').expect(200)).body.data.entry).toMatchObject({ category_id: null, category_source: 'NONE' });
    expect((await parse('今天小木盒 300 [wrong-amount]').expect(200)).body.data.entry).toMatchObject({ amount_minor: '30100', flags: ['AMOUNT_UNVERIFIED'] });
    expect(await f.prisma.expenseRecord.count({ where: { spaceId } })).toBe(0);
  });

  it('finds the payer among the current participants', async () => {
    const payer = async (text: string, actor = 0) => (await parse(text, randomUUID(), actor).expect(200)).body.data.payer;
    expect(await payer('今天 Member paid 晚餐 900')).toEqual({ status: 'MATCHED', user_id: f.users[1].id, text: 'Member' });
    expect(await payer('今天 Owner paid 晚餐 900')).toMatchObject({ status: 'DEFAULT_ME', user_id: f.users[0].id });
    expect(await payer('今天 Owner paid 晚餐 900', 1)).toMatchObject({ status: 'MATCHED', user_id: f.users[0].id });
    // In the group, but not in this chest.
    expect(await payer('今天 Governor paid 晚餐 900')).toEqual({ status: 'NOT_FOUND', user_id: f.users[0].id, text: 'Governor' });
    await f.prisma.user.update({ where: { id: f.users[2].id }, data: { displayName: 'Other member' } });
    try {
      await f.prisma.spaceParticipant.create({ data: { spaceId, userId: f.users[2].id, role: 'PARTICIPANT', effectiveFrom: new Date(taipeiDay()) } });
      // Part of a word is nobody; a whole word that two names share is several people.
      expect(await payer('今天 memb paid 晚餐 900')).toMatchObject({ status: 'NOT_FOUND' });
      await f.prisma.user.update({ where: { id: f.users[1].id }, data: { displayName: 'New member' } });
      expect(await payer('今天 member paid 晚餐 900')).toEqual({ status: 'AMBIGUOUS', user_id: f.users[0].id, text: 'member' });
      await f.prisma.user.update({ where: { id: f.users[1].id }, data: { displayName: 'Member' } });
      // Nobody but a member of that day can be saved as the payer.
      expect(await payer('昨天 Member paid 晚餐 900')).toMatchObject({ status: 'NOT_FOUND' });
    } finally { await f.prisma.user.update({ where: { id: f.users[2].id }, data: { displayName: 'Group governor' } }); }
  });

  it('never sends a member name, the chest or the group to the model', async () => {
    const asked = jest.spyOn(f.app.get(LlmService), 'completeJson');
    await parse('今天晚餐 900').expect(200);
    const sent = JSON.stringify(asked.mock.calls);
    expect(asked).toHaveBeenCalledTimes(1);
    for (const hidden of ['Member', 'Owner', 'Box', 'P2 fixture', ...f.users.map(user => user.id), spaceId, f.groupId]) expect(sent).not.toContain(hidden);
  });

  it('gives only the count for none or several, and no amount for a refund', async () => {
    // As the other participant: the per-minute limit counts per user over the whole file.
    expect((await parse('今天天氣很好', randomUUID(), 1).expect(200)).body.data).toEqual({ entry_count: 0, entry: null, payer: null, usage: { used: 1, limit: 20 } });
    expect((await parse('今天早餐 50，午餐 120', randomUUID(), 1).expect(200)).body.data).toEqual({ entry_count: 2, entry: null, payer: null, usage: { used: 2, limit: 20 } });
    expect((await parse('咖啡退款 50', randomUUID(), 1).expect(200)).body.data.entry).toMatchObject({ title: '咖啡退款', amount_minor: null, amount_parts_minor: [], flags: ['REFUND_OR_INCOME'] });
  });

  it('offers the group categories, not the personal ones', async () => {
    const asked = jest.spyOn(f.app.get(LlmService), 'completeJson');
    const own = (await f.call('post', '/me/taxonomy').send({ kind: 'CATEGORY', name: 'Mine only' }).expect(201)).body.data.id;
    const shared = (await f.call('post', `/groups/${f.groupId}/taxonomy`, 2).send({ kind: 'CATEGORY', name: 'Ours' }).expect(201)).body.data.id;
    await parse('今天晚餐 900').expect(200);
    const ids = (JSON.parse(asked.mock.calls[0][0].user) as { categories: Array<{ id: string }> }).categories.map(item => item.id);
    expect(ids).toContain(shared); expect(ids).not.toContain(own); expect(ids).not.toContain(category('uncategorized'));
  });

  it('shares the daily count with the personal chest and replays a resend for free', async () => {
    const own = (await f.call('post', '/me/spaces').send({ name: 'Mine', mode: 'PERSONAL_EXPENSES', timezone: 'Asia/Taipei' }).expect(201)).body.data.id;
    await f.call('post', `/spaces/${own}/personal-imports/parse-text`).send({ request_id: randomUUID(), text: '木盒 300' }).expect(200);
    const id = randomUUID();
    const first = await parse('木盒 300', id).expect(200);
    expect(first.body.data.usage).toEqual({ used: 2, limit: 20 });
    expect((await parse('木盒 300', id).expect(200)).body).toEqual(first.body);
    expect((await parse('木盒 301', id).expect(409)).body.message).toBe('IDEMPOTENCY_KEY_REUSED');
    expect((await parse('木盒 300 [unavailable]').expect(503)).body.message).toBe('LLM_UNAVAILABLE');
    expect((await parse('木盒 300 [quota]').expect(429)).body.message).toBe('LLM_QUOTA_EXHAUSTED');
    expect((await parse('木盒 300 [invalid]').expect(503)).body.message).toBe('LLM_UNAVAILABLE');
    expect((await status().expect(200)).body.data).toEqual({ available: true, used: 2, limit: 20 });
    expect((await f.call('get', `/spaces/${own}/personal-imports/ai-status`).expect(200)).body.data.used).toBe(2);
    // The other participant has a count of their own.
    expect((await status(1).expect(200)).body.data.used).toBe(0);
    await f.prisma.aiUsageDay.updateMany({ where: { userId: f.users[0].id }, data: { count: 20 } });
    expect((await parse('木盒 300').expect(429)).body.message).toBe('AI_DAILY_LIMIT');
  });

  it('is for current participants of an active shared chest', async () => {
    const both = async (code: number, message: string, actor = 0, box = spaceId) => {
      expect((await parse('木盒 300', randomUUID(), actor, box).expect(code)).body.message).toBe(message);
      expect((await status(actor, box).expect(code)).body.message).toBe(message);
    };
    await parse('   ').expect(400);
    await parse('x'.repeat(1001)).expect(400);
    await both(404, 'SPACE_NOT_FOUND', 2);
    await both(404, 'SPACE_NOT_FOUND', 3);
    await both(409, 'SPACE_MODE_MISMATCH', 0, await group('POOLED_FUND'));
    await f.prisma.spaceParticipant.updateMany({ where: { spaceId, userId: f.users[1].id }, data: { effectiveTo: new Date(taipeiDay()) } });
    await both(404, 'SPACE_NOT_FOUND', 1);
    const archived = await group('SHARED_EXPENSES');
    await f.call('post', `/spaces/${archived}/archive`).send({ version: 1 }).expect(200);
    await both(409, 'SPACE_ARCHIVED', 0, archived);
    expect(await f.prisma.aiUsageDay.count({ where: { userId: { in: f.users.map(user => user.id) } } })).toBe(0);
  });

  it('flags an amount in another currency than the chest', async () => {
    // By the other member: the first one is close to the per-minute limit by now.
    const entry = async (text: string) => (await parse(text, randomUUID(), 1).expect(200)).body.data.entry;
    expect(await entry('今天晚餐 50 美金')).toMatchObject({ title: '晚餐', amount_minor: '5000', flags: ['CURRENCY_MISMATCH'] });
    for (const text of ['今天晚餐 50 台幣', '今天晚餐 50 元', '今天晚餐 50']) expect(await entry(text)).toMatchObject({ amount_minor: '5000', flags: [] });
  });
});
