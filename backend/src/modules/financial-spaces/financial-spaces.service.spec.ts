import { FinancialSpacesService } from './financial-spaces.service';
import { PrismaService } from '../prisma/prisma.service';

describe('space local calendar boundaries', () => {
  const spaces = new FinancialSpacesService(new PrismaService());
  afterEach(() => jest.useRealTimers());
  it.each([
    ['2028-02-28T15:59:59Z', 'Asia/Taipei', '2028-02-28'],
    ['2028-02-28T16:00:00Z', 'Asia/Taipei', '2028-02-29'],
    ['2028-02-29T16:00:00Z', 'Asia/Taipei', '2028-03-01'],
    ['2026-09-11T00:00:00Z', 'America/Los_Angeles', '2026-09-10'],
  ])('uses calendar date at %s in %s', (now, timezone, expected) => {
    jest.useFakeTimers().setSystemTime(new Date(now));
    expect(spaces.today(timezone).toISOString()).toBe(`${expected}T00:00:00.000Z`);
  });
  it('rejects an invalid inherited profile timezone', () => {
    expect(() => spaces.today('Invalid/Profile')).toThrow('SPACE_INPUT_INVALID');
  });
});

describe('participant list projection', () => {
  it('returns the avatar class of each participant, or null without a known one', async () => {
    const rows = [
      { id: 'p-1', userId: 'u-1', role: 'MANAGER', effectiveFrom: new Date('2026-12-01T00:00:00Z'), effectiveTo: null,
        user: { displayName: 'Bard', avatarClass: 'bard' } },
      { id: 'p-2', userId: 'u-2', role: 'PARTICIPANT', effectiveFrom: new Date('2026-12-02T00:00:00Z'), effectiveTo: null,
        user: { displayName: 'None', avatarClass: null } },
      { id: 'p-3', userId: 'u-3', role: 'PARTICIPANT', effectiveFrom: new Date('2026-12-02T00:00:00Z'),
        effectiveTo: new Date('2026-12-03T00:00:00Z'), user: { displayName: 'Unknown', avatarClass: 'knight' } },
    ];
    const findMany = jest.fn().mockResolvedValue(rows);
    const tx = { spaceParticipant: { findMany } };
    const prisma = { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) } as unknown as PrismaService;
    const spaces = new FinancialSpacesService(prisma);
    jest.spyOn(spaces, 'requireParticipant').mockResolvedValue({} as never);
    await expect(spaces.listParticipants('space-1', 'u-1')).resolves.toEqual([
      { id: 'p-1', user_id: 'u-1', display_name: 'Bard', role: 'MANAGER', effective_from: '2026-12-01', effective_to: null, avatar_class: 'bard' },
      { id: 'p-2', user_id: 'u-2', display_name: 'None', role: 'PARTICIPANT', effective_from: '2026-12-02', effective_to: null, avatar_class: null },
      { id: 'p-3', user_id: 'u-3', display_name: 'Unknown', role: 'PARTICIPANT', effective_from: '2026-12-02', effective_to: '2026-12-03', avatar_class: null },
    ]);
    expect(findMany.mock.calls[0][0].include).toEqual({ user: { select: { displayName: true, avatarClass: true } } });
  });
});
