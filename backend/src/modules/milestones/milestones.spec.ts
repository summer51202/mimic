import { QUEST_BOARD_COOLDOWN_MS, currentSpaceRecipients, recordSpaceMilestone } from './milestone-records';
import { MilestonesController } from './milestones.controller';
import { MilestonesService } from './milestones.service';
import { HomeController } from '../home/home.controller';

const space = { id: 'space-1', name: 'Trip chest', groupId: 'group-1' };

function recordTx(existing: object | null, participants: Array<{ userId: string }>) {
  return {
    milestone: { findUnique: jest.fn().mockResolvedValue(existing), create: jest.fn().mockResolvedValue({}) },
    spaceParticipant: { findMany: jest.fn().mockResolvedValue(participants) },
  };
}

describe('space milestones (settlement round, pooled archive)', () => {
  it.each(['SETTLEMENT_ROUND_COMPLETED', 'POOLED_FUND_ARCHIVED'] as const)('records %s once with every current participant', async (kind) => {
    const tx = recordTx(null, [{ userId: 'a' }, { userId: 'b' }]);
    const occurredAt = new Date('2026-12-01T03:00:00Z');
    await recordSpaceMilestone(tx as never, { kind, space, sourceId: 'source-1', occurredAt });
    expect(tx.milestone.findUnique).toHaveBeenCalledWith({ where: { kind_sourceId: { kind, sourceId: 'source-1' } }, select: { id: true } });
    expect(tx.milestone.create).toHaveBeenCalledWith({ data: {
      kind, spaceId: 'space-1', sourceId: 'source-1', spaceNameSnapshot: 'Trip chest', occurredAt,
      recipients: { create: [{ userId: 'a' }, { userId: 'b' }] },
    } });
  });

  it('does nothing when the same source already has its milestone (replay, second call)', async () => {
    const tx = recordTx({ id: 'existing' }, [{ userId: 'a' }]);
    await recordSpaceMilestone(tx as never, { kind: 'SETTLEMENT_ROUND_COMPLETED', space, sourceId: 'batch-1', occurredAt: new Date() });
    expect(tx.milestone.create).not.toHaveBeenCalled();
    expect(tx.spaceParticipant.findMany).not.toHaveBeenCalled();
  });

  it('only addresses open participations of active users with an active group membership', async () => {
    const tx = recordTx(null, [{ userId: 'b' }, { userId: 'b' }, { userId: 'a' }]);
    expect(await currentSpaceRecipients(tx as never, space)).toEqual(['b', 'a']);
    expect(tx.spaceParticipant.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      spaceId: 'space-1', effectiveTo: null,
      user: { status: 'ACTIVE', memberships: { some: { groupId: 'group-1', status: 'ACTIVE' } } },
    } }));
    await currentSpaceRecipients(tx as never, { id: 'personal', groupId: null });
    expect(tx.spaceParticipant.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: {
      spaceId: 'personal', effectiveTo: null, user: { status: 'ACTIVE' },
    } }));
  });
});

describe('quest board cleared (spec §3.1)', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  function setup(flipped: number, recent: object | null) {
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(flipped),
      milestone: { findFirst: jest.fn().mockResolvedValue(recent), create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $executeRaw: jest.fn().mockResolvedValue(1), $transaction: (work: (client: unknown) => unknown) => work(tx) };
    return { tx, prisma, service: new MilestonesService(prisma as never, {} as never) };
  }
  const sql = (call: unknown[]) => (call[0] as string[]).join('?');

  it('opens the board while there is at least one task and never records a milestone then', async () => {
    const { tx, prisma, service } = setup(1, null);
    await service.observeQuestBoard('user-1', 3, now);
    expect(sql(prisma.$executeRaw.mock.calls[0])).toContain('SET "quest_board_open" = true');
    expect(sql(prisma.$executeRaw.mock.calls[0])).toContain('"quest_board_open" = false');
    expect(tx.milestone.create).not.toHaveBeenCalled();
  });

  it('records QUEST_BOARD_CLEARED for the user alone when an open board reaches zero', async () => {
    const { tx, service } = setup(1, null);
    await service.observeQuestBoard('user-1', 0, now);
    expect(sql(tx.$executeRaw.mock.calls[0])).toContain('SET "quest_board_open" = false');
    expect(sql(tx.$executeRaw.mock.calls[0])).toContain('"quest_board_open" = true');
    expect(tx.milestone.findFirst).toHaveBeenCalledWith({ where: { kind: 'QUEST_BOARD_CLEARED', userId: 'user-1',
      occurredAt: { gt: new Date(now.getTime() - QUEST_BOARD_COOLDOWN_MS) } }, select: { id: true } });
    expect(tx.milestone.create).toHaveBeenCalledWith({ data: { kind: 'QUEST_BOARD_CLEARED', userId: 'user-1', occurredAt: now,
      recipients: { create: { userId: 'user-1' } } } });
  });

  it('records nothing when the board was not open (zero stays zero, or another request already flipped it)', async () => {
    const { tx, service } = setup(0, null);
    await service.observeQuestBoard('user-1', 0, now);
    expect(tx.milestone.findFirst).not.toHaveBeenCalled();
    expect(tx.milestone.create).not.toHaveBeenCalled();
  });

  it('closes the board but records at most one milestone per 20 hours', async () => {
    const { tx, service } = setup(1, { id: 'earlier' });
    await service.observeQuestBoard('user-1', 0, now);
    expect(tx.milestone.create).not.toHaveBeenCalled();
    expect(QUEST_BOARD_COOLDOWN_MS).toBe(20 * 60 * 60 * 1000);
  });
});

describe('Home and task center feed the quest board', () => {
  it('observes the computed count after the read and keeps the response unchanged', async () => {
    const home = { context: { kind: 'PERSONAL' }, cards: [], task_count: 2 };
    const tasks = { items: [], count: 0 };
    const service = { home: jest.fn().mockResolvedValue(home), tasks: jest.fn().mockResolvedValue(tasks) };
    const milestones = { observeQuestBoard: jest.fn().mockResolvedValue(undefined) };
    const controller = new HomeController(service as never, milestones as never);
    const actor = { userId: 'actor', email: 'actor@example.test' };
    await expect(controller.home(actor, undefined)).resolves.toEqual({ data: home });
    await expect(controller.tasks(actor)).resolves.toEqual({ data: tasks });
    expect(milestones.observeQuestBoard.mock.calls).toEqual([['actor', 2], ['actor', 0]]);
  });

  it('never fails Home when the quest-board write fails', async () => {
    const service = { home: jest.fn().mockResolvedValue({ task_count: 0 }), tasks: jest.fn() };
    const milestones = { observeQuestBoard: jest.fn().mockRejectedValue(new Error('db down')) };
    const controller = new HomeController(service as never, milestones as never);
    jest.spyOn((controller as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
    await expect(controller.home({ userId: 'actor', email: 'a@example.test' }, undefined)).resolves.toEqual({ data: { task_count: 0 } });
  });
});

describe('MilestonesController', () => {
  it('scopes every route to the signed-in user', async () => {
    const service = { list: jest.fn().mockResolvedValue({ items: [], next_cursor: null }),
      pending: jest.fn().mockResolvedValue({ items: [], total: 0 }), celebrate: jest.fn().mockResolvedValue({ celebrated_ids: [] }) };
    const controller = new MilestonesController(service as never);
    const actor = { userId: 'me', email: 'me@example.test' };
    await controller.list(actor, { cursor: 'c' });
    await controller.pending(actor);
    await controller.celebrated(actor, { ids: ['x'] });
    expect(service.list).toHaveBeenCalledWith('me', 'c');
    expect(service.pending).toHaveBeenCalledWith('me');
    expect(service.celebrate).toHaveBeenCalledWith('me', ['x']);
  });
});
