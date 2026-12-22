import { randomUUID } from 'crypto';
import { createSpaceTestApp } from './helpers/space-test-app';
import { CATEGORY_CATALOG, TAG_CATALOG, UNCATEGORIZED_ID } from '../src/modules/taxonomy/system-taxonomy';

// Import P1 (docs/superpowers/specs/2026-12-15-phase-import-p1-design.md §7, §10). All titles are made up.
const category = (key: string) => CATEGORY_CATALOG.find(term => term.systemKey === `category.${key}`)!.id;
const tag = (key: string) => TAG_CATALOG.find(term => term.systemKey === `tag.${key}`)!.id;

describe('personal imports', () => {
  let f: Awaited<ReturnType<typeof createSpaceTestApp>>;
  let spaceId: string;
  beforeAll(async () => { f = await createSpaceTestApp(); });
  beforeEach(async () => {
    spaceId = (await f.call('post', '/me/spaces').send({ name: 'Import box', mode: 'PERSONAL_EXPENSES' }).expect(201)).body.data.id;
  });
  afterAll(async () => { if (f) await f.close(); });
  const row = (title: string, amount = '12000', date = '2026-11-28') => ({ occurred_on: date, title, amount_minor: amount });
  const body = (rows: object[], requestId = randomUUID()) => ({ request_id: requestId, source: { kind: 'CSV', name: 'card-2026-11.csv' }, rows });

  it('classifies by history, then keyword, then uncategorized, and flags possible duplicates without writing', async () => {
    await f.call('post', `/spaces/${spaceId}/personal-expenses`).send({ request_id: randomUUID(), amount_minor: '14500',
      occurred_on: '2026-11-30', title: '星巴克 市府', category_id: category('entertainment'), tag_ids: [tag('friends')] }).expect(201);
    const other = (await f.call('post', '/me/spaces').send({ name: 'Other box', mode: 'PERSONAL_EXPENSES' }).expect(201)).body.data.id;
    await f.call('post', `/spaces/${other}/personal-expenses`).send({ request_id: randomUUID(), amount_minor: '8900',
      occurred_on: '2026-10-01', title: '全家便利商店', category_id: category('household'), tag_ids: [tag('breakfast')] }).expect(201);
    const before = await f.prisma.spaceAuditEvent.count({ where: { spaceId } });
    const preview = await f.call('post', `/spaces/${spaceId}/personal-imports/preview`).send({ rows: [
      { row: 1, ...row('全家便利商店-信義店', '8900') },
      { row: 2, ...row('UBER EATS 台北', '35600') },
      { row: 3, ...row('星巴克-市府門市', '14500', '2026-11-30') },
      { row: 4, ...row('某某有限公司') },
      { row: 5, title: '沒有日期的列' },
    ] }).expect(200);
    expect(preview.body.data.rows).toEqual([
      { row: 1, category_id: category('household'), tag_ids: [tag('breakfast')], source: 'HISTORY', reason_key: 'HISTORY_EXACT', reason_params: { title: '全家便利商店' } },
      { row: 2, category_id: category('food'), tag_ids: [tag('delivery')], source: 'KEYWORD', reason_key: 'KEYWORD', reason_params: { keyword: 'UBER EATS' } },
      { row: 3, category_id: category('entertainment'), tag_ids: [tag('friends')], source: 'HISTORY', reason_key: 'HISTORY_PREFIX',
        reason_params: { title: '星巴克 市府' }, duplicate_of: { expense_id: expect.any(String), occurred_on: '2026-11-30', title: '星巴克 市府', amount_minor: '14500' } },
      { row: 4, category_id: UNCATEGORIZED_ID, tag_ids: [], source: 'NONE', reason_key: 'NONE', reason_params: {} },
      { row: 5, category_id: UNCATEGORIZED_ID, tag_ids: [], source: 'NONE', reason_key: 'NONE', reason_params: {} },
    ]);
    expect(await f.prisma.spaceAuditEvent.count({ where: { spaceId } })).toBe(before);
    expect(await f.prisma.importBatch.count({ where: { spaceId } })).toBe(0);
    await f.call('post', `/spaces/${spaceId}/personal-imports/preview`).send({ rows: Array.from({ length: 2001 }, (_, i) => ({ row: i, title: 'x' })) }).expect(400);
  });

  it('writes the whole batch with audit, taxonomy and batch id, and no milestone', async () => {
    const milestones = await f.prisma.milestone.count();
    const response = await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body([
      { ...row('全家便利商店-信義店', '8900'), category_id: category('food'), tag_ids: [tag('breakfast')] },
      { ...row('台北捷運公司', '128000', '2026-11-29'), note: 'monthly' },
    ])).expect(201);
    const { batch, expense_ids } = response.body.data;
    expect(batch).toMatchObject({ row_count: 2, total_minor: '136900', source: { kind: 'CSV', name: 'card-2026-11.csv' }, undone_at: null, active_count: 2 });
    expect(expense_ids).toHaveLength(2);
    const records = await f.prisma.expenseRecord.findMany({ where: { id: { in: expense_ids } }, include: { tags: true } });
    expect(records.every(record => record.importBatchId === batch.id && record.status === 'ACTIVE')).toBe(true);
    const first = records.find(record => record.id === expense_ids[0])!;
    expect([first.title, first.categoryId, first.tags.map(t => t.tagId)]).toEqual(['全家便利商店-信義店', category('food'), [tag('breakfast')]]);
    expect(records.find(record => record.id === expense_ids[1])).toMatchObject({ categoryId: UNCATEGORIZED_ID, note: 'monthly' });
    expect(await f.prisma.spaceAuditEvent.count({ where: { spaceId, action: 'EXPENSE_CREATED' } })).toBe(2);
    const space = await f.prisma.financialSpace.findUniqueOrThrow({ where: { id: spaceId } });
    expect(space.version).toBe(2);
    expect(space.firstFormalRecordAt).not.toBeNull();
    expect(await f.prisma.milestone.count()).toBe(milestones);
    const month = (await f.call('get', `/spaces/${spaceId}/personal-expenses?month=2026-11`).expect(200)).body.data;
    expect(month.spending_minor).toBe('136900');
    // The existing record projection is unchanged: an old Web with strict schemas keeps working.
    expect(Object.keys(month.items[0]).sort()).toEqual(['amount_minor', 'category_id', 'category_name', 'created_at', 'created_by', 'currency',
      'entry_type', 'id', 'note', 'occurred_on', 'space_id', 'status', 'tag_ids', 'title', 'updated_at', 'updated_by', 'version']);
  });

  it('writes nothing when any row fails and names every failed row', async () => {
    const response = await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body([
      row('ok row'), row('future row', '100', '2999-01-01'), { ...row('bad category'), category_id: tag('coffee') }, row('', '100'), row('zero', '0'),
    ])).expect(400);
    expect(response.body).toMatchObject({ message: 'IMPORT_ROWS_INVALID', rows: [
      { index: 1, code: 'EXPENSE_DATE_INVALID' }, { index: 2, code: 'TAXONOMY_SELECTION_INVALID' },
      { index: 3, code: 'EXPENSE_TITLE_INVALID' }, { index: 4, code: 'EXPENSE_AMOUNT_INVALID' },
    ] });
    expect(await f.prisma.expenseRecord.count({ where: { spaceId } })).toBe(0);
    expect(await f.prisma.importBatch.count({ where: { spaceId } })).toBe(0);
    await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body(Array.from({ length: 501 }, () => row('many')))).expect(400);
    await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body([])).expect(400);
    await f.call('post', `/spaces/${spaceId}/personal-imports`).send({ ...body([row('x')]), source: { kind: 'PHOTO', name: 'x' } }).expect(400);
  });

  it('accepts the 500-row limit in one transaction', async () => {
    const started = Date.now();
    const created = (await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body(Array.from({ length: 500 }, (_, i) =>
      ({ ...row(`Bulk ${i}`, String(100 + i)), tag_ids: [tag('lunch')] })))).expect(201)).body.data;
    expect(created.batch).toMatchObject({ row_count: 500, total_minor: String(500 * 100 + (499 * 500) / 2) });
    expect(await f.prisma.expenseRecordTag.count({ where: { expense: { importBatchId: created.batch.id } } })).toBe(500);
    expect(Date.now() - started).toBeLessThan(20_000);
  });

  it('replays a resend with the same request id and rejects a different payload', async () => {
    const request = body([row('Replay one'), row('Replay two', '500')]);
    const first = await f.call('post', `/spaces/${spaceId}/personal-imports`).send(request).expect(201);
    const again = await f.call('post', `/spaces/${spaceId}/personal-imports`).send(request).expect(201);
    expect(again.body).toEqual(first.body);
    expect(await f.prisma.expenseRecord.count({ where: { spaceId } })).toBe(2);
    await f.call('post', `/spaces/${spaceId}/personal-imports`).send({ ...request, rows: [row('Replay one')] }).expect(409);
    const [a, b] = await Promise.all([body([row('Race')], randomUUID())].flatMap(r => [r, r])
      .map(r => f.call('post', `/spaces/${spaceId}/personal-imports`).send(r)));
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body).toEqual(b.body);
    expect(await f.prisma.importBatch.count({ where: { spaceId } })).toBe(2);
  });

  it('keeps imports to the owner of an active personal space', async () => {
    const request = body([row('Private')]);
    await f.call('post', `/spaces/${spaceId}/personal-imports`, 1).send(request).expect(404);
    await f.call('post', `/spaces/${spaceId}/personal-imports/preview`, 1).send({ rows: [{ row: 0, title: 'x' }] }).expect(404);
    await f.call('get', `/spaces/${spaceId}/personal-imports`, 3).expect(404);
    const shared = (await f.call('post', `/groups/${f.groupId}/spaces`).send({ name: 'Shared', mode: 'SHARED_EXPENSES' }).expect(201)).body.data.id;
    await f.call('post', `/spaces/${shared}/personal-imports`).send(request).expect(409);
    const archived = (await f.call('post', '/me/spaces').send({ name: 'Old box', mode: 'PERSONAL_EXPENSES' }).expect(201)).body.data.id;
    await f.call('post', `/spaces/${archived}/archive`).send({ version: 1 }).expect(200);
    expect((await f.call('post', `/spaces/${archived}/personal-imports`).send(request).expect(409)).body.message).toBe('SPACE_ARCHIVED');
    await f.call('post', `/spaces/${archived}/personal-imports/preview`).send({ rows: [{ row: 0, title: 'x' }] }).expect(409);
    expect((await f.call('get', `/spaces/${archived}/personal-imports`).expect(200)).body.data.batches).toEqual([]);
  });

  it('undoes a whole batch, including records edited later, once, within 30 days', async () => {
    const created = (await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body([row('Undo one'), row('Undo two', '700'), row('Undo three', '900')])).expect(201)).body.data;
    const [editedId, removedId] = created.expense_ids;
    await f.call('patch', `/spaces/${spaceId}/personal-expenses/${editedId}`).send({ request_id: randomUUID(), version: 1,
      amount_minor: '15000', occurred_on: '2026-11-27', title: 'Undo one edited' }).expect(200);
    await f.call('post', `/spaces/${spaceId}/personal-expenses/${removedId}/delete`).send({ request_id: randomUUID(), version: 1 }).expect(200);
    const listed = (await f.call('get', `/spaces/${spaceId}/personal-imports`).expect(200)).body.data.batches;
    expect(listed).toEqual([expect.objectContaining({ id: created.batch.id, active_count: 2, undone_at: null })]);
    const undo = { request_id: randomUUID() };
    const result = await f.call('post', `/spaces/${spaceId}/personal-imports/${created.batch.id}/undo`).send(undo).expect(200);
    expect(result.body.data).toMatchObject({ deleted_count: 2, batch: { id: created.batch.id, active_count: 0, undone_at: expect.any(String) } });
    expect(await f.prisma.expenseRecord.count({ where: { importBatchId: created.batch.id, status: 'ACTIVE' } })).toBe(0);
    expect(await f.prisma.spaceAuditEvent.count({ where: { spaceId, action: 'EXPENSE_DELETED' } })).toBe(3);
    expect((await f.call('post', `/spaces/${spaceId}/personal-imports/${created.batch.id}/undo`).send({ request_id: randomUUID() }).expect(200)).body).toEqual(result.body);
    expect((await f.call('get', `/spaces/${spaceId}/personal-expenses?month=2026-11`).expect(200)).body.data.items).toEqual([]);
    await f.call('post', `/spaces/${spaceId}/personal-imports/${randomUUID()}/undo`).send(undo).expect(404);
    await f.call('post', `/spaces/${spaceId}/personal-imports/${created.batch.id}/undo`, 1).send(undo).expect(404);

    const old = (await f.call('post', `/spaces/${spaceId}/personal-imports`).send(body([row('Old import')])).expect(201)).body.data.batch;
    await f.prisma.importBatch.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) } });
    expect((await f.call('post', `/spaces/${spaceId}/personal-imports/${old.id}/undo`).send({ request_id: randomUUID() }).expect(409)).body.message).toBe('IMPORT_UNDO_EXPIRED');
    expect((await f.call('get', `/spaces/${spaceId}/personal-imports`).expect(200)).body.data.batches.map((b: { id: string }) => b.id)).toEqual([created.batch.id]);
  });

  it('limits previews per user', async () => {
    const own = (await f.call('post', '/me/spaces', 3).send({ name: 'Limit box', mode: 'PERSONAL_EXPENSES' }).expect(201)).body.data.id;
    for (let i = 0; i < 20; i++) await f.call('post', `/spaces/${own}/personal-imports/preview`, 3).send({ rows: [{ row: 0, title: 'x' }] }).expect(200);
    expect((await f.call('post', `/spaces/${own}/personal-imports/preview`, 3).send({ rows: [{ row: 0, title: 'x' }] }).expect(429)).body.message).toBe('IMPORT_RATE_LIMITED');
  });
});
