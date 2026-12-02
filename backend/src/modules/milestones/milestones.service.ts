import { BadRequestException, Injectable } from '@nestjs/common';
import { MilestoneKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { QUEST_BOARD_COOLDOWN_MS } from './milestone-records';

export const MILESTONE_PAGE_SIZE = 20;
export const MILESTONE_PENDING_LIMIT = 5;

export type MilestoneItem = {
  id: string;
  kind: MilestoneKind;
  /** Only while the current user can still open the space; otherwise null (the log shows the name without a link). */
  space_id: string | null;
  /** The space name when the milestone happened; null for QUEST_BOARD_CLEARED. */
  space_name: string | null;
  occurred_at: string;
};

type Tx = Prisma.TransactionClient;
type Row = { id: string; kind: MilestoneKind; spaceId: string | null; spaceNameSnapshot: string | null; occurredAt: Date };
const rowSelect = { id: true, kind: true, spaceId: true, spaceNameSnapshot: true, occurredAt: true } as const;

@Injectable()
export class MilestonesService {
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService) {}

  /**
   * Spec §3.1: called whenever the backend computes this user's task count (Home, task center).
   * >= 1 opens the board; 0 closes an open board and, outside the 20-hour window, records
   * QUEST_BOARD_CLEARED. The flip is a conditional UPDATE, so concurrent reads create one milestone at most.
   * Raw SQL keeps "User".updated_at untouched.
   */
  async observeQuestBoard(userId: string, taskCount: number, now = new Date()): Promise<void> {
    if (taskCount > 0) {
      await this.prisma.$executeRaw`UPDATE "User" SET "quest_board_open" = true WHERE "id" = ${userId}::uuid AND "quest_board_open" = false`;
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.$executeRaw`UPDATE "User" SET "quest_board_open" = false WHERE "id" = ${userId}::uuid AND "quest_board_open" = true`;
      if (flipped === 0) return;
      const recent = await tx.milestone.findFirst({ where: {
        kind: 'QUEST_BOARD_CLEARED', userId, occurredAt: { gt: new Date(now.getTime() - QUEST_BOARD_COOLDOWN_MS) },
      }, select: { id: true } });
      if (recent) return;
      await tx.milestone.create({ data: { kind: 'QUEST_BOARD_CLEARED', userId, occurredAt: now, recipients: { create: { userId } } } });
    });
  }

  /** The adventure log: newest first, MILESTONE_PAGE_SIZE per page, cursor = the last id of the previous page. */
  list(userId: string, cursor?: string) {
    return this.prisma.$transaction(async (tx) => {
      let after: Row | null = null;
      if (cursor) {
        after = (await tx.milestoneRecipient.findUnique({ where: { milestoneId_userId: { milestoneId: cursor, userId } },
          select: { milestone: { select: rowSelect } } }))?.milestone ?? null;
        if (!after) throw new BadRequestException('MILESTONE_CURSOR_INVALID');
      }
      const rows = await tx.milestone.findMany({
        where: { recipients: { some: { userId } }, ...(after ? { OR: [
          { occurredAt: { lt: after.occurredAt } }, { occurredAt: after.occurredAt, id: { lt: after.id } },
        ] } : {}) },
        select: rowSelect, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: MILESTONE_PAGE_SIZE + 1,
      });
      const page = rows.slice(0, MILESTONE_PAGE_SIZE);
      return {
        items: await this.project(tx, userId, page),
        next_cursor: rows.length > MILESTONE_PAGE_SIZE ? page[page.length - 1].id : null,
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  /** Not yet celebrated: oldest first, at most MILESTONE_PENDING_LIMIT, plus the total. */
  pending(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const where = { recipients: { some: { userId, celebratedAt: null } } };
      const [rows, total] = await Promise.all([
        tx.milestone.findMany({ where, select: rowSelect, orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }], take: MILESTONE_PENDING_LIMIT }),
        tx.milestone.count({ where }),
      ]);
      return { items: await this.project(tx, userId, rows), total };
    }, { isolationLevel: 'RepeatableRead' });
  }

  /**
   * Marks the user's own recipient rows as celebrated. Ids that are not the user's are ignored, already
   * celebrated rows keep their first time, so repeating the call changes nothing. Returns the requested ids
   * that are now celebrated for this user.
   */
  async celebrate(userId: string, ids: string[], now = new Date()) {
    const unique = [...new Set(ids)];
    return this.prisma.$transaction(async (tx) => {
      await tx.milestoneRecipient.updateMany({ where: { userId, milestoneId: { in: unique }, celebratedAt: null }, data: { celebratedAt: now } });
      const rows = await tx.milestoneRecipient.findMany({ where: { userId, milestoneId: { in: unique }, celebratedAt: { not: null } },
        select: { milestoneId: true }, orderBy: { milestoneId: 'asc' } });
      return { celebrated_ids: rows.map(row => row.milestoneId) };
    });
  }

  private async project(tx: Tx, userId: string, rows: Row[]): Promise<MilestoneItem[]> {
    const viewable = await this.viewableSpaces(tx, userId, [...new Set(rows.flatMap(row => row.spaceId ? [row.spaceId] : []))]);
    return rows.map(row => ({
      id: row.id, kind: row.kind, space_id: row.spaceId && viewable.has(row.spaceId) ? row.spaceId : null,
      space_name: row.spaceNameSnapshot, occurred_at: row.occurredAt.toISOString(),
    }));
  }

  /** Same access rule as FinancialSpacesService.requireParticipant, for a page of spaces at once. */
  private async viewableSpaces(tx: Tx, userId: string, ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const spaces = await tx.financialSpace.findMany({
      where: { id: { in: ids }, participants: { some: { userId, effectiveTo: null, user: { status: 'ACTIVE' } } },
        OR: [{ groupId: null }, { group: { members: { some: { userId, status: 'ACTIVE' } } } }] },
      select: { id: true, timezone: true, participants: { where: { userId, effectiveTo: null }, select: { effectiveFrom: true } } },
    });
    return new Set(spaces.filter(space => space.participants.some(p => p.effectiveFrom <= this.spaces.today(space.timezone))).map(space => space.id));
  }
}
