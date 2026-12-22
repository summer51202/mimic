import { ConflictException, HttpException, HttpStatus } from '@nestjs/common';

/** Import P2 (spec §2, §6.3): AI calls per user and day, shared by text entries and category suggestions. */
export const AI_DAILY_LIMIT = 20;
export const AI_REPLAY_MS = 10 * 60 * 1000;
const MAX_REPLAYS = 5000;

export interface AiUsage { used: number; limit: number }

/**
 * Counts a call only after it succeeded. Calls still running hold a place, so parallel requests cannot pass the limit.
 * Held in memory, per API instance; the count itself is in the database.
 */
export class AiGate {
  private readonly running = new Map<string, number>();
  private readonly replays = new Map<string, { hash: string; at: number; result: Promise<unknown> }>();
  constructor(private readonly limit = AI_DAILY_LIMIT, private readonly now: () => number = Date.now) {}

  /** The same key within ten minutes gets the first result; a failed call is forgotten so it can be retried. */
  replay<T>(key: string, hash: string, run: () => Promise<T>): Promise<T> {
    for (const [old, entry] of this.replays) {
      if (entry.at > this.now() - AI_REPLAY_MS && this.replays.size <= MAX_REPLAYS) break;
      this.replays.delete(old);
    }
    const known = this.replays.get(key);
    if (known) {
      if (known.hash !== hash) throw new ConflictException('IDEMPOTENCY_KEY_REUSED');
      return known.result as Promise<T>;
    }
    const result = run();
    const entry = { hash, at: this.now(), result };
    this.replays.set(key, entry);
    result.catch(() => { if (this.replays.get(key) === entry) this.replays.delete(key); });
    return result;
  }

  async spend<T>(userId: string, readUsed: () => Promise<number>, addOne: () => Promise<number>, call: () => Promise<T>): Promise<{ value: T; usage: AiUsage }> {
    // Counted before the read: a call that finishes in between is seen twice at worst, never missed.
    const mine = (this.running.get(userId) ?? 0) + 1;
    this.running.set(userId, mine);
    try {
      if (await readUsed() + mine > this.limit) throw new HttpException('AI_DAILY_LIMIT', HttpStatus.TOO_MANY_REQUESTS);
      const value = await call();
      return { value, usage: { used: await addOne(), limit: this.limit } };
    } finally {
      const left = this.running.get(userId)! - 1;
      if (left) this.running.set(userId, left); else this.running.delete(userId);
    }
  }
}
