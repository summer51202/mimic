import { createHash } from 'crypto';
import { HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { FinancialSpace, Prisma } from '@prisma/client';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { LlmError } from '../llm/llm.types';
import { LlmService } from '../llm/llm.service';
import { PrismaService } from '../prisma/prisma.service';
import { AI_DAILY_LIMIT, AiGate, AiUsage } from './ai-usage';
import { ImportRateLimiter } from './import-rows';

/** The limits around every AI call. One instance for personal and shared spending, so both use up the same daily count. */
@Injectable()
export class AiCallsService {
  private readonly gate = new AiGate();
  // Failed calls are not counted per day, so a per-minute limit protects the vendor's quota.
  private readonly limiter = new ImportRateLimiter();
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService, private readonly llm: LlmService) {}

  async status(actorId: string, space: FinancialSpace): Promise<{ available: boolean } & AiUsage> {
    return { available: this.llm.available, used: await this.used(actorId, this.spaces.today(space.timezone)), limit: AI_DAILY_LIMIT };
  }

  /** A resend of the same request gets the first result without another call. */
  once<T>(kind: string, spaceId: string, actorId: string, requestId: string, payload: unknown, run: () => Promise<T>): Promise<T> {
    const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    return this.gate.replay(`${kind}:${actorId}:${spaceId}:${requestId}`, hash, async () => {
      if (!this.limiter.take(actorId)) throw new HttpException('IMPORT_RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS);
      return run();
    });
  }

  /** Counts the call when it succeeded; null from `call` means the answer broke the schema. */
  async ask<T>(actorId: string, space: FinancialSpace, call: () => Promise<T | null>): Promise<{ value: T; usage: AiUsage }> {
    const day = this.spaces.today(space.timezone);
    try {
      return await this.gate.spend(actorId, () => this.used(actorId, day), () => this.addOne(actorId, day), async () => {
        const value = await call();
        if (value === null) throw new LlmError('LLM_UNAVAILABLE');
        return value;
      });
    } catch (error) {
      if (!(error instanceof LlmError)) throw error;
      if (error.code === 'LLM_QUOTA_EXHAUSTED') throw new HttpException(error.code, HttpStatus.TOO_MANY_REQUESTS);
      throw new ServiceUnavailableException(error.code);
    }
  }

  private async used(userId: string, usageDate: Date): Promise<number> {
    return (await this.prisma.aiUsageDay.findUnique({ where: { userId_usageDate: { userId, usageDate } } }))?.count ?? 0;
  }

  private async addOne(userId: string, usageDate: Date): Promise<number> {
    const where: Prisma.AiUsageDayWhereUniqueInput = { userId_usageDate: { userId, usageDate } };
    return (await this.prisma.aiUsageDay.upsert({ where, create: { userId, usageDate, count: 1 }, update: { count: { increment: 1 } } })).count;
  }
}
