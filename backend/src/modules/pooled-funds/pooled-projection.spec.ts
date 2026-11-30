import { Prisma } from '@prisma/client';
import { CommitmentRow, projectOccurrence } from './pooled-projection';

type OccurrenceRow = CommitmentRow['occurrences'][number];

const due = new Date('2026-11-20T00:00:00.000Z');
const confirmedAt = new Date('2026-11-20T03:04:05.000Z');

function occurrence(status: OccurrenceRow['status'], contribution: OccurrenceRow['contribution']): OccurrenceRow {
  return {
    id: '00000000-0000-4000-8000-000000000001', commitmentId: '00000000-0000-4000-8000-000000000002',
    participantUserId: '00000000-0000-4000-8000-000000000003', dueOn: due, amountMinor: new Prisma.Decimal('1000'),
    status, version: 2, confirmedById: status === 'CONFIRMED' ? '00000000-0000-4000-8000-000000000003' : null,
    confirmedAt: status === 'CONFIRMED' ? confirmedAt : null, skippedById: null, skippedAt: null,
    canceledById: null, canceledAt: null, contribution,
  } as OccurrenceRow;
}

const contribution = {
  id: '00000000-0000-4000-8000-0000000000c1', spaceId: '00000000-0000-4000-8000-000000000004',
  occurrenceId: '00000000-0000-4000-8000-000000000001', participantUserId: '00000000-0000-4000-8000-000000000003',
  amountMinor: new Prisma.Decimal('1000'), confirmedById: '00000000-0000-4000-8000-000000000003', confirmedAt,
} as NonNullable<OccurrenceRow['contribution']>;

describe('pooled occurrence projection', () => {
  it('exposes the formal contribution id for a confirmed occurrence', () => {
    expect(projectOccurrence(occurrence('CONFIRMED', contribution), '2026-11-27')).toMatchObject({
      status: 'CONFIRMED', contribution_id: contribution.id,
    });
  });

  it.each(['EXPECTED', 'SKIPPED', 'CANCELED'] as const)('projects a null contribution id while %s', (status) => {
    expect(projectOccurrence(occurrence(status, null), '2026-11-27')).toMatchObject({ status, contribution_id: null });
  });

  it('never exposes a contribution id for an occurrence that is not confirmed', () => {
    expect(projectOccurrence(occurrence('EXPECTED', contribution), '2026-11-27').contribution_id).toBeNull();
  });

  it('projects null when a confirmed row was loaded without its contribution', () => {
    expect(projectOccurrence(occurrence('CONFIRMED', null), '2026-11-27').contribution_id).toBeNull();
  });
});
