import { randomUUID } from 'crypto';
import { createSpaceTestApp } from './helpers/space-test-app';
import { CATEGORY_CATALOG, TAG_CATALOG, UNCATEGORIZED_ID } from '../src/modules/taxonomy/system-taxonomy';

// Import P2 (docs/superpowers/specs/2026-12-22-phase-import-p2-design.md §6, §9), with the fake provider. All texts are made up.
const category = (key: string) => CATEGORY_CATALOG.find(term => term.systemKey === `category.${key}`)!.id;
const tag = (key: string) => TAG_CATALOG.find(term => term.systemKey === `tag.${key}`)!.id;
const taipeiDay = (offset = 0) => new Date(Date.now() + 8 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);

describe('personal imports with AI', () => {
  let f: Awaited<ReturnType<typeof createSpaceTestApp>>;
  let spaceId: string;
  beforeAll(async () => { f = await createSpaceTestApp(); });
  beforeEach(async () => {
    process.env.MIMIC_LLM_PROVIDER = 'fake';
    await f.prisma.aiUsageDay.deleteMany({ where: { userId: { in: f.users.map(user => user.id) } } });
    spaceId = (await f.call('post', '/me/spaces').send({ name: 'Text box', mode: 'PERSONAL_EXPENSES', timezone: 'Asia/Taipei' }).expect(201)).body.data.id;
  });
  afterAll(async () => { if (f) await f.close(); });
  const parse = (text: string, requestId = randomUUID(), actor = 0, box = spaceId) =>
    f.call('post', `/spaces/${box}/personal-imports/parse-text`, actor).send({ request_id: requestId, text });
  const suggest = (titles: string[], requestId = randomUUID()) =>
    f.call('post', `/spaces/${spaceId}/personal-imports/suggest-categories`).send({ request_id: requestId, titles });
  const status = async () => (await f.call('get', `/spaces/${spaceId}/personal-imports/ai-status`).expect(200)).body.data;

  it('turns a sentence into rows: history, keyword, AI, then uncategorized, without writing', async () => {
    await f.call('post', `/spaces/${spaceId}/personal-expenses`).send({ request_id: randomUUID(), amount_minor: '6000',
      occurred_on: taipeiDay(-1), title: '手作皂', category_id: category('gifts'), tag_ids: [tag('friends')] }).expect(201);
    const { rows, usage } = (await parse('昨天手作皂 60，今天全聯牛奶 95 雞蛋 120，小木盒 300，不明物 40，咖啡退款 50').expect(200)).body.data;
    expect(usage).toEqual({ used: 1, limit: 20 });
    expect(rows).toEqual([
      { row: 1, occurred_on: taipeiDay(-1), title: '手作皂', amount_minor: '6000', amount_parts_minor: ['6000'], category_id: category('gifts'),
        tag_ids: [tag('friends')], source: 'HISTORY', reason_key: 'HISTORY_EXACT', reason_params: { title: '手作皂' }, flags: [],
        duplicate_of: { expense_id: expect.any(String), occurred_on: taipeiDay(-1), title: '手作皂', amount_minor: '6000' } },
      { row: 2, occurred_on: taipeiDay(), title: '全聯牛奶 雞蛋', amount_minor: '21500', amount_parts_minor: ['9500', '12000'], category_id: category('household'),
        tag_ids: [tag('supermarket')], source: 'KEYWORD', reason_key: 'KEYWORD', reason_params: { keyword: '全聯' }, flags: [] },
      { row: 3, occurred_on: taipeiDay(), title: '小木盒', amount_minor: '30000', amount_parts_minor: ['30000'], category_id: category('food'),
        tag_ids: [], source: 'AI', reason_key: 'AI', reason_params: {}, flags: ['DATE_ASSUMED'] },
      { row: 4, occurred_on: taipeiDay(), title: '不明物', amount_minor: '4000', amount_parts_minor: ['4000'], category_id: UNCATEGORIZED_ID,
        tag_ids: [], source: 'NONE', reason_key: 'NONE', reason_params: {}, flags: ['DATE_ASSUMED'] },
      expect.objectContaining({ row: 5, title: '咖啡退款', source: 'KEYWORD', flags: ['DATE_ASSUMED', 'REFUND_OR_INCOME'] }),
    ]);
    expect(await f.prisma.expenseRecord.count({ where: { spaceId } })).toBe(1);
    expect(await f.prisma.importBatch.count({ where: { spaceId } })).toBe(0);
  });

  it('flags an amount the text does not hold and returns no rows for small talk', async () => {
    const wrong = (await parse('今天小木盒 300 [wrong-amount]').expect(200)).body.data.rows;
    expect(wrong[0]).toMatchObject({ amount_minor: '30100', flags: ['AMOUNT_UNVERIFIED'] });
    expect((await parse('今天天氣很好').expect(200)).body.data).toEqual({ rows: [], usage: { used: 2, limit: 20 } });
  });

  it('counts success only, replays a resend for free, and stops at the daily limit without calling', async () => {
    expect((await parse('木盒 300 [unavailable]').expect(503)).body.message).toBe('LLM_UNAVAILABLE');
    expect((await parse('木盒 300 [quota]').expect(429)).body.message).toBe('LLM_QUOTA_EXHAUSTED');
    expect((await parse('木盒 300 [invalid]').expect(503)).body.message).toBe('LLM_UNAVAILABLE');
    expect(await status()).toEqual({ available: true, used: 0, limit: 20 });
    const id = randomUUID();
    const first = await parse('木盒 300', id).expect(200);
    expect((await parse('木盒 300', id).expect(200)).body).toEqual(first.body);
    expect((await parse('木盒 301', id).expect(409)).body.message).toBe('IDEMPOTENCY_KEY_REUSED');
    expect((await suggest(['木盒', '木盒', '不明']).expect(200)).body.data).toEqual({
      suggestions: [{ title: '木盒', category_id: category('food') }, { title: '不明', category_id: null }], usage: { used: 2, limit: 20 } });
    expect(await status()).toEqual({ available: true, used: 2, limit: 20 });
    await f.prisma.aiUsageDay.updateMany({ where: { userId: f.users[0].id }, data: { count: 20 } });
    expect((await parse('木盒 300 [unavailable]').expect(429)).body.message).toBe('AI_DAILY_LIMIT');
    expect((await suggest(['木盒']).expect(429)).body.message).toBe('AI_DAILY_LIMIT');
    expect(await status()).toEqual({ available: true, used: 20, limit: 20 });
  });

  it('is off without a key', async () => {
    const key = process.env.GROQ_API_KEY;
    process.env.MIMIC_LLM_PROVIDER = 'groq'; delete process.env.GROQ_API_KEY;
    try {
      expect(await status()).toEqual({ available: false, used: 0, limit: 20 });
      expect((await parse('木盒 300').expect(503)).body.message).toBe('LLM_UNAVAILABLE');
    } finally { if (key !== undefined) process.env.GROQ_API_KEY = key; }
  });

  it('keeps the endpoints to the owner of an active personal space and checks the input', async () => {
    await parse('木盒 300', randomUUID(), 1).expect(404);
    await f.call('get', `/spaces/${spaceId}/personal-imports/ai-status`, 3).expect(404);
    await parse('').expect(400);
    await parse('   ').expect(400);
    await parse('x'.repeat(1001)).expect(400);
    await suggest([]).expect(400);
    await suggest(Array.from({ length: 51 }, (_, i) => `t${i}`)).expect(400);
    const shared = (await f.call('post', `/groups/${f.groupId}/spaces`).send({ name: 'Shared', mode: 'SHARED_EXPENSES' }).expect(201)).body.data.id;
    await parse('木盒 300', randomUUID(), 0, shared).expect(409);
    await f.call('post', `/spaces/${spaceId}/archive`).send({ version: 1 }).expect(200);
    expect((await parse('木盒 300').expect(409)).body.message).toBe('SPACE_ARCHIVED');
    expect((await suggest(['木盒']).expect(409)).body.message).toBe('SPACE_ARCHIVED');
    expect((await status()).used).toBe(0);
  });

  it('writes, lists and undoes a TEXT batch', async () => {
    const created = (await f.call('post', `/spaces/${spaceId}/personal-imports`).send({ request_id: randomUUID(), source: { kind: 'TEXT', name: '今天木盒 300' },
      rows: [{ occurred_on: taipeiDay(), title: '木盒', amount_minor: '30000' }] }).expect(201)).body.data;
    expect(created.batch.source).toEqual({ kind: 'TEXT', name: '今天木盒 300' });
    expect((await f.call('get', `/spaces/${spaceId}/personal-imports`).expect(200)).body.data.batches[0].source.kind).toBe('TEXT');
    expect((await f.call('post', `/spaces/${spaceId}/personal-imports/${created.batch.id}/undo`).send({ request_id: randomUUID() }).expect(200)).body.data.deleted_count).toBe(1);
  });
});
