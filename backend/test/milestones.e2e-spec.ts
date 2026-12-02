import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { createSpaceTestApp } from './helpers/space-test-app';
import { assertSpacesTestDatabase } from './helpers/financial-spaces-db';
import { finishBatch, sharedSettlementCase } from './helpers/shared-settlement-case';
import { QUEST_BOARD_COOLDOWN_MS } from '../src/modules/milestones/milestone-records';

// Phase milestones (spec §3, §4, §7) over real PostgreSQL and HTTP.
assertSpacesTestDatabase(process.env.DATABASE_URL);

describe('milestones: triggers, recipients and the /me/milestones API', () => {
  let f: Awaited<ReturnType<typeof createSpaceTestApp>>;
  beforeAll(async () => { f = await createSpaceTestApp(); });
  afterAll(async () => { if (f) await f.close(); });

  const pending = async (actor: number) => (await f.call('get', '/me/milestones/pending', actor).expect(200)).body.data;
  const log = async (actor: number, cursor?: string) =>
    (await f.call('get', `/me/milestones${cursor ? `?cursor=${cursor}` : ''}`, actor).expect(200)).body.data;
  const recipients = async (milestoneId: string) => (await f.prisma.milestoneRecipient.findMany({ where: { milestoneId },
    orderBy: { userId: 'asc' } })).map(row => ({ userId: row.userId, celebrated: row.celebratedAt !== null }));
  const participant = async (spaceId: string, userIndex: number) =>
    (await f.call('get', `/spaces/${spaceId}/participants`).expect(200)).body.data
      .find((row: { user_id: string; effective_to: string | null }) => row.user_id === f.users[userIndex].id && row.effective_to === null);
  const version = async (spaceId: string, actor = 0) => (await f.call('get', `/spaces/${spaceId}`, actor).expect(200)).body.data.version as number;
  const sorted = (...indexes: number[]) => indexes.map(index => f.users[index].id).sort();

  it('records a completed settlement round in the completing transaction for current participants only', async () => {
    const c = await sharedSettlementCase(f, true);
    // users[2] leaves before the round completes: they must not receive it.
    const leaving = await participant(c.spaceId, 2);
    await f.call('post', `/spaces/${c.spaceId}/participants/${leaving.id}/end`, 2).send({ version: await version(c.spaceId) }).expect(200);
    await f.call('post', `${c.root}/shared-expenses`).send(c.expense()).expect(201);
    const batch = (await f.call('post', `${c.root}/shared-settlements`).send(await c.batchInput()).expect(201)).body.data;
    expect(batch.status).toBe('PENDING');
    expect(await f.prisma.milestone.count({ where: { spaceId: c.spaceId } })).toBe(0);

    // The last confirmation completes the batch; its response is unchanged (no milestone fields).
    const transfer = batch.transfers[0];
    const path = `${c.root}/shared-settlements/${batch.id}/transfers/${transfer.id}`;
    const payer = f.users.findIndex(user => user.id === transfer.from_user_id);
    const payee = f.users.findIndex(user => user.id === transfer.to_user_id);
    await f.call('post', `${path}/sent`, payer).send({ request_id: randomUUID(), version: transfer.version }).expect(200);
    const received = { request_id: randomUUID(), version: transfer.version + 1 };
    const done = (await f.call('post', `${path}/received`, payee).send(received).expect(200)).body.data;
    expect(done.status).toBe('COMPLETED');
    expect(Object.keys(done).sort()).toEqual(Object.keys(batch).sort());

    const milestone = await f.prisma.milestone.findUniqueOrThrow({ where: { kind_sourceId: { kind: 'SETTLEMENT_ROUND_COMPLETED', sourceId: batch.id } } });
    expect(milestone).toMatchObject({ spaceId: c.spaceId, userId: null, spaceNameSnapshot: 'Settlement test' });
    const stored = await f.prisma.sharedSettlementBatch.findUniqueOrThrow({ where: { id: batch.id } });
    expect(milestone.occurredAt).toEqual(stored.completedAt);
    expect(await recipients(milestone.id)).toEqual(sorted(0, 1).map(userId => ({ userId, celebrated: false })));

    // An idempotent replay of the completing request creates nothing new.
    await f.call('post', `${path}/received`, payee).send(received).expect(200);
    expect(await f.prisma.milestone.count({ where: { spaceId: c.spaceId } })).toBe(1);

    const item = { id: milestone.id, kind: 'SETTLEMENT_ROUND_COMPLETED', space_id: c.spaceId, space_name: 'Settlement test',
      occurred_at: milestone.occurredAt.toISOString() };
    expect(await pending(0)).toEqual({ items: [item], total: 1 });
    expect(await pending(1)).toEqual({ items: [item], total: 1 });
    expect(await pending(2)).toEqual({ items: [], total: 0 });
    expect(await pending(3)).toEqual({ items: [], total: 0 });

    // A round with nothing left to transfer completes at once and is a milestone too.
    const empty = (await f.call('post', `${c.root}/shared-settlements`).send(await c.batchInput(c.today)).expect(201)).body.data;
    expect(empty.status).toBe('COMPLETED');
    expect(await f.prisma.milestone.count({ where: { kind: 'SETTLEMENT_ROUND_COMPLETED', sourceId: empty.id } })).toBe(1);
    expect((await pending(0)).total).toBe(2);

    // The log keeps the name at the time; once the user can no longer open the space it has no link.
    await f.call('patch', `/spaces/${c.spaceId}`).send({ name: 'Renamed chest', version: await version(c.spaceId) }).expect(200);
    expect((await log(1)).items.find((row: { id: string }) => row.id === milestone.id)).toEqual(item);
    const member = await participant(c.spaceId, 1);
    await f.call('post', `/spaces/${c.spaceId}/participants/${member.id}/end`, 1).send({ version: await version(c.spaceId) }).expect(200);
    expect((await log(1)).items.find((row: { id: string }) => row.id === milestone.id)).toEqual({ ...item, space_id: null });
    expect((await log(0)).items.find((row: { id: string }) => row.id === milestone.id)).toEqual(item);
  });

  it('records an archived pooled fund for its current participants, not for one who left', async () => {
    const space = (await f.call('post', `/groups/${f.groupId}/spaces`).send({ name: 'Camp fund', mode: 'POOLED_FUND' }).expect(201)).body.data;
    const root = `/spaces/${space.id}/pooled-funds`;
    const member = (await f.call('post', `/spaces/${space.id}/participants`).send({ user_id: f.users[1].id, version: 1 }).expect(201)).body.data;
    await f.call('post', `/spaces/${space.id}/participants`).send({ user_id: f.users[2].id, version: 2 }).expect(201);
    const closing = await f.call('post', `${root}/closing`).send({ request_id: randomUUID(), version: 3 }).expect(200);
    expect(await f.prisma.milestone.count({ where: { spaceId: space.id } })).toBe(0);
    await f.call('post', `/spaces/${space.id}/participants/${member.id}/end`).send({ version: closing.body.data.space.version }).expect(200);
    const archiveRequest = { request_id: randomUUID(), version: await version(space.id) };
    const archived = (await f.call('post', `${root}/archive`).send(archiveRequest).expect(200)).body.data;
    expect(Object.keys(archived).sort()).toEqual(['space', 'summary']);
    await f.call('post', `${root}/archive`).send(archiveRequest).expect(200);

    const milestones = await f.prisma.milestone.findMany({ where: { spaceId: space.id } });
    expect(milestones).toHaveLength(1);
    const stored = await f.prisma.financialSpace.findUniqueOrThrow({ where: { id: space.id } });
    expect(milestones[0]).toMatchObject({ kind: 'POOLED_FUND_ARCHIVED', sourceId: space.id, spaceNameSnapshot: 'Camp fund', occurredAt: stored.archivedAt });
    expect(await recipients(milestones[0].id)).toEqual(sorted(0, 2).map(userId => ({ userId, celebrated: false })));
    expect((await pending(1)).items.some((row: { id: string }) => row.id === milestones[0].id)).toBe(false);
  });

  it('records QUEST_BOARD_CLEARED when an open board reaches zero, at most once per 20 hours', async () => {
    const board = await f.prisma.user.findUniqueOrThrow({ where: { id: f.users[1].id }, select: { questBoardOpen: true, updatedAt: true } });
    expect(board.questBoardOpen).toBe(false);

    // Zero tasks on a board that was never open: nothing.
    expect((await f.call('get', '/home', 1).expect(200)).body.data.task_count).toBe(0);
    expect(await f.prisma.milestone.count({ where: { kind: 'QUEST_BOARD_CLEARED', userId: f.users[1].id } })).toBe(0);

    // A due pooled contribution opens the board; confirming it clears the board on the next read.
    const pool = (await f.call('post', `/groups/${f.groupId}/spaces`, 0).send({ name: 'Quest pool', mode: 'POOLED_FUND' }).expect(201)).body.data;
    await f.call('post', `/spaces/${pool.id}/participants`, 0).send({ user_id: f.users[1].id, version: 1 }).expect(201);
    const commit = async (name: string) => (await f.call('post', `/spaces/${pool.id}/pooled-funds/commitments`, 0).send({
      request_id: randomUUID(), version: await version(pool.id), name, cadence: 'MONTHLY', interval: 1,
      starts_on: pool.opened_on, ends_on: pool.opened_on, generate_through: pool.opened_on, default_amount_minor: '100', overrides: [],
    }).expect(201)).body.data;
    const mine = (commitment: { occurrences: Array<{ id: string; participant_user_id: string }> }) =>
      commitment.occurrences.find(row => row.participant_user_id === f.users[1].id)!;
    const confirm = (occurrenceId: string) => f.call('post', `/spaces/${pool.id}/pooled-funds/occurrences/${occurrenceId}/confirm`, 1)
      .send({ request_id: randomUUID(), version: 1 }).expect(200);
    const member = () => f.prisma.milestone.findMany({ where: { kind: 'QUEST_BOARD_CLEARED', userId: f.users[1].id }, orderBy: { occurredAt: 'asc' } });

    const first = await commit('First');
    expect((await f.call('get', '/tasks', 1).expect(200)).body.data.count).toBeGreaterThan(0);
    expect((await f.prisma.user.findUniqueOrThrow({ where: { id: f.users[1].id } })).questBoardOpen).toBe(true);
    await confirm(mine(first).id);
    const home = (await f.call('get', '/home', 1).expect(200)).body.data;
    expect(home.task_count).toBe(0);
    expect(Object.keys(home).sort()).toEqual(['cards', 'context', 'generated_at', 'task_count']);
    const [milestone] = await member();
    expect(milestone).toMatchObject({ spaceId: null, sourceId: null, spaceNameSnapshot: null });
    expect(await recipients(milestone.id)).toEqual([{ userId: f.users[1].id, celebrated: false }]);
    expect((await pending(1)).items).toContainEqual({ id: milestone.id, kind: 'QUEST_BOARD_CLEARED', space_id: null, space_name: null,
      occurred_at: milestone.occurredAt.toISOString() });
    // Personal: the owner of the pool, who also had a task, did not get the member's milestone.
    expect((await pending(0)).items.some((row: { id: string }) => row.id === milestone.id)).toBe(false);
    // The flip never touches the profile's updated_at.
    expect((await f.prisma.user.findUniqueOrThrow({ where: { id: f.users[1].id } })).updatedAt).toEqual(board.updatedAt);

    // Clearing again within 20 hours closes the board without a second milestone.
    const second = await commit('Second');
    expect((await f.call('get', '/home', 1).expect(200)).body.data.task_count).toBeGreaterThan(0);
    await confirm(mine(second).id);
    await f.call('get', '/tasks', 1).expect(200);
    expect(await member()).toHaveLength(1);
    expect((await f.prisma.user.findUniqueOrThrow({ where: { id: f.users[1].id } })).questBoardOpen).toBe(false);

    // After 20 hours the next clearing counts again.
    await f.prisma.milestone.update({ where: { id: milestone.id }, data: { occurredAt: new Date(Date.now() - QUEST_BOARD_COOLDOWN_MS - 1000) } });
    const third = await commit('Third');
    await f.call('get', '/tasks', 1).expect(200);
    await confirm(mine(third).id);
    await f.call('get', '/home', 1).expect(200);
    expect(await member()).toHaveLength(2);
  });

  it('creates one QUEST_BOARD_CLEARED under concurrent reads', async () => {
    const actor = 2;
    await f.prisma.milestone.deleteMany({ where: { userId: f.users[actor].id } });
    await f.prisma.$executeRaw`UPDATE "User" SET "quest_board_open" = true WHERE "id" = ${f.users[actor].id}::uuid`;
    await Promise.all(Array.from({ length: 6 }, (_, i) => f.call('get', i % 2 ? '/tasks' : '/home', actor).expect(200)));
    expect(await f.prisma.milestone.count({ where: { kind: 'QUEST_BOARD_CLEARED', userId: f.users[actor].id } })).toBe(1);
  });

  it('pages the adventure log newest first, 20 at a time, and validates the cursor', async () => {
    const actor = 3;
    await f.prisma.milestone.deleteMany({ where: { recipients: { some: { userId: f.users[actor].id } } } });
    const base = Date.UTC(2026, 0, 1);
    // 45 milestones; pairs share a timestamp so the id tie-break is exercised.
    const ids: string[] = [];
    for (let i = 0; i < 45; i += 1) {
      const row = await f.prisma.milestone.create({ data: { kind: 'QUEST_BOARD_CLEARED', userId: f.users[actor].id,
        occurredAt: new Date(base + Math.floor(i / 2) * 60_000), recipients: { create: { userId: f.users[actor].id, celebratedAt: new Date() } } } });
      ids.push(row.id);
    }
    const expected = ids.map((id, i) => ({ id, at: base + Math.floor(i / 2) * 60_000 }))
      .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1)).map(row => row.id);
    const first = await log(actor);
    const second = await log(actor, first.next_cursor);
    const third = await log(actor, second.next_cursor);
    expect([first.items.length, second.items.length, third.items.length]).toEqual([20, 20, 5]);
    expect(third.next_cursor).toBeNull();
    expect([...first.items, ...second.items, ...third.items].map((row: { id: string }) => row.id)).toEqual(expected);
    expect(first.items[0]).toEqual({ id: expected[0], kind: 'QUEST_BOARD_CLEARED', space_id: null, space_name: null,
      occurred_at: new Date(base + 22 * 60_000).toISOString() });

    // Someone else's milestone, an unknown id, a malformed cursor and unknown parameters are rejected.
    const foreign = await f.prisma.milestone.create({ data: { kind: 'QUEST_BOARD_CLEARED', userId: f.users[0].id, occurredAt: new Date(),
      recipients: { create: { userId: f.users[0].id } } } });
    await f.call('get', `/me/milestones?cursor=${foreign.id}`, actor).expect(400);
    await f.call('get', `/me/milestones?cursor=${randomUUID()}`, actor).expect(400);
    await f.call('get', '/me/milestones?cursor=nope', actor).expect(400);
    await f.call('get', '/me/milestones?limit=5', actor).expect(400);
    await f.prisma.milestone.delete({ where: { id: foreign.id } });
  });

  it('lists at most five pending milestones oldest first with the total, and marks only the caller\'s own rows', async () => {
    const actor = 3;
    await f.prisma.milestone.deleteMany({ where: { recipients: { some: { userId: f.users[actor].id } } } });
    const created = [];
    for (let i = 0; i < 7; i += 1) {
      created.push(await f.prisma.milestone.create({ data: { kind: 'QUEST_BOARD_CLEARED', userId: f.users[actor].id,
        occurredAt: new Date(Date.UTC(2026, 5, 7 - i)), recipients: { create: { userId: f.users[actor].id } } } }));
    }
    const oldestFirst = [...created].reverse().map(row => row.id);
    const list = await pending(actor);
    expect(list.total).toBe(7);
    expect(list.items.map((row: { id: string }) => row.id)).toEqual(oldestFirst.slice(0, 5));

    // Another user cannot mark them; the caller's own call is idempotent.
    expect((await f.call('post', '/me/milestones/celebrated', 0).send({ ids: oldestFirst }).expect(200)).body.data)
      .toEqual({ celebrated_ids: [] });
    expect((await pending(actor)).total).toBe(7);
    const body = { ids: oldestFirst.slice(0, 5) };
    const marked = (await f.call('post', '/me/milestones/celebrated', actor).send(body).expect(200)).body.data;
    expect(marked).toEqual({ celebrated_ids: [...body.ids].sort() });
    const firstTimes = await f.prisma.milestoneRecipient.findMany({ where: { userId: f.users[actor].id }, orderBy: { milestoneId: 'asc' } });
    expect((await f.call('post', '/me/milestones/celebrated', actor).send(body).expect(200)).body.data).toEqual(marked);
    expect(await f.prisma.milestoneRecipient.findMany({ where: { userId: f.users[actor].id }, orderBy: { milestoneId: 'asc' } })).toEqual(firstTimes);
    expect(await pending(actor)).toMatchObject({ total: 2, items: oldestFirst.slice(5).map(id => ({ id })) });

    for (const invalid of [{}, { ids: [] }, { ids: ['nope'] }, { ids: Array.from({ length: 51 }, () => randomUUID()) }, { ids: [randomUUID()], extra: 1 }]) {
      await f.call('post', '/me/milestones/celebrated', actor).send(invalid).expect(400);
    }
  });

  it('requires a signed-in user on every route', async () => {
    const server = f.app.getHttpServer();
    await request(server).get('/api/v1/me/milestones').expect(401);
    await request(server).get('/api/v1/me/milestones/pending').expect(401);
    await request(server).post('/api/v1/me/milestones/celebrated').send({ ids: [randomUUID()] }).expect(401);
  });
});
