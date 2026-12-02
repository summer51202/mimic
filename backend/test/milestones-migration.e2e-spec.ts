import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { RequestValidationPipe } from '../src/common/pipes/request-validation.pipe';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { assertMigrationOnlyTestDatabase } from './helpers/migration-only-db';

// Phase milestones (spec §4.1, §7): on a database built only by `prisma migrate deploy`, replays the
// migration's own backfill statements over history that predates milestones and checks that it records
// completed rounds and archived funds for current participants, already celebrated, and nothing else.
assertMigrationOnlyTestDatabase(process.env.DATABASE_URL);

const migrationSql = readFileSync(join(__dirname, '../prisma/migrations/20261201000100_milestones/migration.sql'), 'utf8').replace(/\r\n/g, '\n');
const backfill = migrationSql.slice(migrationSql.indexOf('-- Backfill'))
  .split(';').map(statement => statement.split('\n').filter(line => !line.trimStart().startsWith('--')).join('\n').trim())
  .filter(Boolean);

describe('milestones migration backfill on a migrate-deploy-only database', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const users: Array<{ id: string; token: string }> = [];
  let groupId: string;
  const spaces: string[] = [];
  const secrets = [process.env.JWT_ACCESS_SECRET, process.env.JWT_REFRESH_SECRET];
  const call = (method: 'get' | 'post' | 'patch', path: string, actor = 0) =>
    request(app.getHttpServer())[method](`/api/v1${path}`).set('Authorization', `Bearer ${users[actor].token}`);
  const version = async (spaceId: string, actor = 0) => (await call('get', `/spaces/${spaceId}`, actor).expect(200)).body.data.version as number;
  const participantId = async (spaceId: string, actor: number) => (await call('get', `/spaces/${spaceId}/participants`).expect(200)).body.data
    .find((row: { user_id: string; effective_to: string | null }) => row.user_id === users[actor].id && row.effective_to === null).id as string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = 'phase-milestones-local-access-only';
    process.env.JWT_REFRESH_SECRET = 'phase-milestones-local-refresh-only';
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new RequestValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);
    for (const name of ['Owner', 'Member', 'Leaver']) {
      const response = await request(app.getHttpServer()).post('/api/v1/auth/register').send({
        email: `${randomUUID()}@phase-milestones.test`, password: 'Test-phase-milestones-123!', display_name: name,
      }).expect(201);
      users.push({ id: response.body.data.user.id, token: response.body.data.access_token });
    }
    groupId = (await call('post', '/groups').send({ name: 'Milestone history', group_type: 'group', default_currency: 'TWD' }).expect(201)).body.data.id;
    for (const actor of [1, 2]) {
      const invite = await call('post', `/groups/${groupId}/invites`).send({}).expect(201);
      await call('post', '/group-invites/accept', actor).send({ invite_code: invite.body.data.invite_code }).expect(201);
    }
  });

  afterAll(async () => {
    if (prisma) {
      const ids = users.map(user => user.id);
      await prisma.milestone.deleteMany({ where: { OR: [{ spaceId: { in: spaces } }, { userId: { in: ids } }] } });
      const spaceWhere = { id: { in: spaces } };
      await prisma.pooledOperationReceipt.deleteMany({ where: { space: spaceWhere } });
      await prisma.sharedOperationReceipt.deleteMany({ where: { space: spaceWhere } });
      await prisma.sharedSettlementBatch.deleteMany({ where: { space: spaceWhere } });
      await prisma.expenseRecordTag.deleteMany({ where: { expense: { space: spaceWhere } } });
      await prisma.expenseMutationReceipt.deleteMany({ where: { space: spaceWhere } });
      await prisma.expenseRecord.deleteMany({ where: { space: spaceWhere } });
      await prisma.spaceAuditEvent.deleteMany({ where: { space: spaceWhere } });
      await prisma.spaceParticipant.deleteMany({ where: { space: spaceWhere } });
      await prisma.financialSpace.deleteMany({ where: spaceWhere });
      if (groupId) {
        await prisma.auditLog.deleteMany({ where: { groupId } });
        await prisma.groupInvite.deleteMany({ where: { groupId } });
        await prisma.groupMember.deleteMany({ where: { groupId } });
        await prisma.group.deleteMany({ where: { id: groupId } });
      }
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    if (app) await app.close();
    for (const [i, key] of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'].entries()) {
      if (secrets[i] === undefined) delete process.env[key]; else process.env[key] = secrets[i];
    }
  });

  it('has the milestone tables, the enum, the shape check and a closed quest board for existing users', async () => {
    const columns = await prisma.$queryRaw<Array<{ column_name: string; is_nullable: string; column_default: string | null }>>`
      SELECT column_name, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'User' AND column_name = 'quest_board_open'`;
    expect(columns).toEqual([{ column_name: 'quest_board_open', is_nullable: 'NO', column_default: 'false' }]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: users[0].id } })).questBoardOpen).toBe(false);
    await expect(prisma.$executeRaw`INSERT INTO "milestones" ("id", "kind", "user_id", "space_name_snapshot", "occurred_at")
      VALUES (gen_random_uuid(), 'QUEST_BOARD_CLEARED', ${users[0].id}::uuid, 'not allowed', now())`).rejects.toThrow(/milestones_shape_check/);
    await expect(prisma.$executeRaw`INSERT INTO "milestones" ("id", "kind", "occurred_at")
      VALUES (gen_random_uuid(), 'POOLED_FUND_ARCHIVED', now())`).rejects.toThrow(/milestones_shape_check/);
  });

  it('backfills completed rounds and archived funds for current participants, already celebrated', async () => {
    // History: a shared space with a completed round (users 0, 1; user 2 left), a pending round elsewhere,
    // an archived pooled fund (users 0, 2; user 1 left) and an active pooled fund.
    const shared = (await call('post', `/groups/${groupId}/spaces`).send({ name: 'Old trip', mode: 'SHARED_EXPENSES' }).expect(201)).body.data;
    spaces.push(shared.id);
    for (const actor of [1, 2]) await call('post', `/spaces/${shared.id}/participants`).send({ user_id: users[actor].id, version: await version(shared.id) }).expect(201);
    const start = new Date(`${shared.opened_on}T00:00:00Z`); start.setUTCDate(start.getUTCDate() - 2);
    const day = (offset: number) => { const d = new Date(start); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
    await prisma.financialSpace.update({ where: { id: shared.id }, data: { openedOn: start } });
    await prisma.spaceParticipant.updateMany({ where: { spaceId: shared.id }, data: { effectiveFrom: start } });
    await call('post', `/spaces/${shared.id}/participants/${await participantId(shared.id, 2)}/end`, 2).send({ version: await version(shared.id) }).expect(200);
    await call('post', `/spaces/${shared.id}/shared-expenses`).send({ request_id: randomUUID(), title: 'Dinner', occurred_on: day(0), amount_minor: '1000',
      payers: [{ user_id: users[0].id, amount_minor: '1000' }],
      allocations: [{ user_id: users[0].id, amount_minor: '500' }, { user_id: users[1].id, amount_minor: '500' }] }).expect(201);
    const batch = (await call('post', `/spaces/${shared.id}/shared-settlements`).send({ request_id: randomUUID(), period_end: day(1), version: await version(shared.id) }).expect(201)).body.data;
    const transfer = batch.transfers[0];
    const path = `/spaces/${shared.id}/shared-settlements/${batch.id}/transfers/${transfer.id}`;
    await call('post', `${path}/sent`, 1).send({ request_id: randomUUID(), version: 1 }).expect(200);
    await call('post', `${path}/received`, 0).send({ request_id: randomUUID(), version: 2 }).expect(200);
    await call('post', `/spaces/${shared.id}/shared-expenses`).send({ request_id: randomUUID(), title: 'Taxi', occurred_on: day(2), amount_minor: '300',
      payers: [{ user_id: users[1].id, amount_minor: '300' }],
      allocations: [{ user_id: users[0].id, amount_minor: '300' }] }).expect(201);
    const open = (await call('post', `/spaces/${shared.id}/shared-settlements`).send({ request_id: randomUUID(), period_end: day(2), version: await version(shared.id) }).expect(201)).body.data;
    expect(open.status).toBe('PENDING');

    const archivedFund = (await call('post', `/groups/${groupId}/spaces`).send({ name: 'Old camp fund', mode: 'POOLED_FUND' }).expect(201)).body.data;
    const activeFund = (await call('post', `/groups/${groupId}/spaces`).send({ name: 'Live fund', mode: 'POOLED_FUND' }).expect(201)).body.data;
    spaces.push(archivedFund.id, activeFund.id);
    for (const actor of [1, 2]) await call('post', `/spaces/${archivedFund.id}/participants`).send({ user_id: users[actor].id, version: await version(archivedFund.id) }).expect(201);
    const fundRoot = `/spaces/${archivedFund.id}/pooled-funds`;
    await call('post', `${fundRoot}/closing`).send({ request_id: randomUUID(), version: await version(archivedFund.id) }).expect(200);
    await call('post', `/spaces/${archivedFund.id}/participants/${await participantId(archivedFund.id, 1)}/end`).send({ version: await version(archivedFund.id) }).expect(200);
    await call('post', `${fundRoot}/archive`).send({ request_id: randomUUID(), version: await version(archivedFund.id) }).expect(200);

    // Turn this into pre-migration history: no milestone rows, and a recorded name change afterwards.
    await prisma.milestone.deleteMany({ where: { spaceId: { in: spaces } } });
    await prisma.financialSpace.update({ where: { id: shared.id }, data: { name: 'Old trip (renamed)' } });
    expect(await prisma.milestone.count()).toBe(0);

    const before = new Date();
    await prisma.$transaction(backfill.map(statement => prisma.$executeRawUnsafe(statement)));
    const after = new Date();

    const rows = await prisma.milestone.findMany({ where: { spaceId: { in: spaces } }, include: { recipients: true }, orderBy: { kind: 'asc' } });
    const completed = await prisma.sharedSettlementBatch.findUniqueOrThrow({ where: { id: batch.id } });
    const fund = await prisma.financialSpace.findUniqueOrThrow({ where: { id: archivedFund.id } });
    expect(rows.map(row => ({ kind: row.kind, spaceId: row.spaceId, sourceId: row.sourceId, userId: row.userId,
      name: row.spaceNameSnapshot, occurredAt: row.occurredAt, recipients: row.recipients.map(r => r.userId).sort() }))).toEqual([
      { kind: 'SETTLEMENT_ROUND_COMPLETED', spaceId: shared.id, sourceId: batch.id, userId: null, name: 'Old trip (renamed)',
        occurredAt: completed.completedAt, recipients: [users[0].id, users[1].id].sort() },
      { kind: 'POOLED_FUND_ARCHIVED', spaceId: archivedFund.id, sourceId: archivedFund.id, userId: null, name: 'Old camp fund',
        occurredAt: fund.archivedAt, recipients: [users[0].id, users[2].id].sort() },
    ]);
    // Every backfilled recipient is already celebrated (at migration time), so nobody gets a catch-up screen.
    for (const recipient of rows.flatMap(row => row.recipients)) {
      expect(recipient.celebratedAt).not.toBeNull();
      expect(recipient.celebratedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
      expect(recipient.celebratedAt!.getTime()).toBeLessThanOrEqual(after.getTime() + 1000);
    }
    expect(await prisma.milestone.count({ where: { kind: 'QUEST_BOARD_CLEARED' } })).toBe(0);
    for (const actor of [0, 1, 2]) {
      expect((await call('get', '/me/milestones/pending', actor).expect(200)).body.data).toEqual({ items: [], total: 0 });
    }
    // They are in the adventure log, newest first; the space link follows current access.
    const log = (await call('get', '/me/milestones', 0).expect(200)).body.data;
    expect(log.items.map((row: { kind: string }) => row.kind)).toEqual(
      fund.archivedAt! > completed.completedAt! ? ['POOLED_FUND_ARCHIVED', 'SETTLEMENT_ROUND_COMPLETED'] : ['SETTLEMENT_ROUND_COMPLETED', 'POOLED_FUND_ARCHIVED']);
    const memberLog = (await call('get', '/me/milestones', 1).expect(200)).body.data;
    expect(memberLog.items).toEqual([{ id: rows[0].id, kind: 'SETTLEMENT_ROUND_COMPLETED', space_id: shared.id,
      space_name: 'Old trip (renamed)', occurred_at: completed.completedAt!.toISOString() }]);

    // New activity after the migration still celebrates normally.
    const pendingRound = await prisma.sharedSettlementBatch.findUniqueOrThrow({ where: { id: open.id }, include: { transfers: true } });
    const next = pendingRound.transfers[0];
    const nextPath = `/spaces/${shared.id}/shared-settlements/${open.id}/transfers/${next.id}`;
    await call('post', `${nextPath}/sent`, 0).send({ request_id: randomUUID(), version: 1 }).expect(200);
    await call('post', `${nextPath}/received`, 1).send({ request_id: randomUUID(), version: 2 }).expect(200);
    for (const actor of [0, 1]) {
      expect((await call('get', '/me/milestones/pending', actor).expect(200)).body.data).toMatchObject({ total: 1,
        items: [{ kind: 'SETTLEMENT_ROUND_COMPLETED', space_id: shared.id, space_name: 'Old trip (renamed)' }] });
    }
    expect((await call('get', '/me/milestones/pending', 2).expect(200)).body.data.total).toBe(0);
  });
});
