import { AI_REPLAY_MS, AiGate } from './ai-usage';

function counter(start = 0) {
  let used = start;
  return { read: async () => used, add: async () => ++used, get used() { return used; } };
}

describe('daily AI count', () => {
  it('counts a call only after it succeeded', async () => {
    const gate = new AiGate(20); const db = counter();
    await expect(gate.spend('u', db.read, db.add, async () => { throw new Error('down'); })).rejects.toThrow('down');
    expect(db.used).toBe(0);
    expect(await gate.spend('u', db.read, db.add, async () => 'ok')).toEqual({ value: 'ok', usage: { used: 1, limit: 20 } });
  });
  it('refuses past the limit without calling, also for parallel calls', async () => {
    const gate = new AiGate(20); const db = counter(18); const call = jest.fn(async () => 'ok');
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => gate.spend('u', db.read, db.add, call)));
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(2);
    expect(call).toHaveBeenCalledTimes(2);
    expect(db.used).toBe(20);
    await expect(gate.spend('u', db.read, db.add, call)).rejects.toMatchObject({ message: 'AI_DAILY_LIMIT', status: 429 });
  });
  it('replays the same request for ten minutes, refuses other content, and forgets failures', async () => {
    let now = 0; const gate = new AiGate(20, () => now); let runs = 0;
    const run = async () => ++runs;
    expect([await gate.replay('k', 'h', run), await gate.replay('k', 'h', run)]).toEqual([1, 1]);
    expect(() => gate.replay('k', 'other', run)).toThrow('IDEMPOTENCY_KEY_REUSED');
    now = AI_REPLAY_MS;
    expect(await gate.replay('k', 'h', run)).toBe(2);
    await expect(gate.replay('f', 'h', async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(await gate.replay('f', 'h', run)).toBe(3);
  });
});
