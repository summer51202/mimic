import { ConflictException, Injectable } from '@nestjs/common';
import { FinancialSpace, Prisma } from '@prisma/client';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { LlmService } from '../llm/llm.service';
import { AiCallsService } from '../personal-imports/ai-calls.service';
import { AiUsage } from '../personal-imports/ai-usage';
import { ParseTextDto } from '../personal-imports/dto/personal-import.dto';
import { matchImportKeyword } from '../personal-imports/import-keywords';
import { buildTextRows, CategoryChoice, TextFlag } from '../personal-imports/text-parse';
import { PrismaService } from '../prisma/prisma.service';
import { UNCATEGORIZED_ID } from '../taxonomy/system-taxonomy';
import { localizedTermName, resolveUserLocale } from '../taxonomy/term-locale';
import { matchPayer, PayerCandidate, PayerMatch, readSharedTextAnswer, SHARED_TEXT_SYSTEM_PROMPT, sharedTextSchema, sharedTextUserMessage } from './shared-text-parse';

type Category = CategoryChoice & { systemKey: string | null };
export interface SharedTextExpense {
  title: string; occurred_on: string | null; amount_minor: string | null; amount_parts_minor: string[];
  category_id: string | null; category_source: 'KEYWORD' | 'AI' | 'NONE'; flags: TextFlag[];
}
export interface ParseSharedTextResult { entry_count: number; entry: SharedTextExpense | null; payer: PayerMatch | null; usage: AiUsage }

/** One shared expense from a sentence. Reads only; the text is never stored or logged, and no member name goes to the model. */
@Injectable()
export class SharedTextService {
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService,
    private readonly llm: LlmService, private readonly calls: AiCallsService) {}

  async status(spaceId: string, actorId: string): Promise<{ available: boolean } & AiUsage> {
    return this.calls.status(actorId, await this.prisma.$transaction(tx => this.authorize(tx, spaceId, actorId)));
  }

  async parse(spaceId: string, actorId: string, dto: ParseTextDto): Promise<ParseSharedTextResult> {
    const { space, categories } = await this.context(spaceId, actorId, dto.locale);
    return this.calls.once('SHARED_TEXT', spaceId, actorId, dto.request_id, [dto.text, dto.locale ?? null], async () => {
      const today = this.spaces.today(space.timezone).toISOString().slice(0, 10);
      const ids = categories.map(category => category.id);
      const { value: entries, usage } = await this.calls.ask(actorId, space, async () => readSharedTextAnswer(await this.llm.completeJson({
        system: SHARED_TEXT_SYSTEM_PROMPT, schema: sharedTextSchema(ids),
        user: sharedTextUserMessage({ today, currency: space.currency, categories, text: dto.text }) }), ids));
      if (entries.length !== 1) return { entry_count: entries.length, entry: null, payer: null, usage };
      // TODO(ana2 §5.7): buildTextRows adds CURRENCY_MISMATCH once `ana2` is merged; nothing to change here. The Web side needs one step, see shared-text-entry.ts.
      const [row] = buildTextRows(entries, { text: dto.text, today, currency: space.currency });
      const refund = row.flags.includes('REFUND_OR_INCOME');
      const payer = matchPayer(entries[0].payer_text, await this.members(spaceId, row.occurredOn ?? today), actorId);
      return { entry_count: 1, usage, payer, entry: { title: row.title, occurred_on: row.occurredOn,
        // A shared expense cannot be negative, so a refund has no amount to fill in.
        ...(refund ? { amount_minor: null, amount_parts_minor: [], flags: ['REFUND_OR_INCOME' as const] }
          : { amount_minor: row.amountMinor, amount_parts_minor: row.amountPartsMinor, flags: row.flags }),
        ...this.category(row.title, row.aiCategoryId, categories) } };
    });
  }

  private async authorize(tx: Prisma.TransactionClient, spaceId: string, actorId: string): Promise<FinancialSpace> {
    const { space } = await this.spaces.requireParticipant(tx, spaceId, actorId);
    if (space.mode !== 'SHARED_EXPENSES') throw new ConflictException('SPACE_MODE_MISMATCH');
    if (space.status !== 'ACTIVE') throw new ConflictException('SPACE_ARCHIVED');
    return space;
  }

  /** The chest and the categories to choose from. Uncategorized is left out: null already says it. */
  private context(spaceId: string, actorId: string, locale?: string): Promise<{ space: FinancialSpace; categories: Category[] }> {
    return this.prisma.$transaction(async tx => {
      const space = await this.authorize(tx, spaceId, actorId);
      const names = locale ?? await resolveUserLocale(tx, actorId);
      const terms = await tx.taxonomyTerm.findMany({ where: { kind: 'CATEGORY', status: 'ACTIVE', id: { not: UNCATEGORIZED_ID },
        scopeKey: { in: ['SYSTEM', `GROUP:${space.groupId}`] } }, orderBy: { id: 'asc' } });
      return { space, categories: terms.map(term => ({ id: term.id, name: localizedTermName(term, names), systemKey: term.systemKey })) };
    });
  }

  /** Current participants who may pay on that day: the same date rule as when the expense is saved. */
  private async members(spaceId: string, day: string): Promise<PayerCandidate[]> {
    const rows = await this.prisma.spaceParticipant.findMany({ where: { spaceId, effectiveTo: null, effectiveFrom: { lte: new Date(`${day}T00:00:00.000Z`) } },
      select: { userId: true, user: { select: { displayName: true } } } });
    return rows.map(row => ({ userId: row.userId, displayName: row.user.displayName }));
  }

  private category(title: string, aiCategoryId: string | null, categories: Category[]): Pick<SharedTextExpense, 'category_id' | 'category_source'> {
    const match = matchImportKeyword(title);
    const known = match && categories.find(category => category.systemKey === match.entry.category);
    if (known) return { category_id: known.id, category_source: 'KEYWORD' };
    return aiCategoryId ? { category_id: aiCategoryId, category_source: 'AI' } : { category_id: null, category_source: 'NONE' };
  }
}
