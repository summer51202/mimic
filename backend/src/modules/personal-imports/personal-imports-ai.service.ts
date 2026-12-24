import { ConflictException, Injectable } from '@nestjs/common';
import { FinancialSpace } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { LlmService } from '../llm/llm.service';
import { UNCATEGORIZED_ID } from '../taxonomy/system-taxonomy';
import { localizedTermName, resolveUserLocale } from '../taxonomy/term-locale';
import { AiCallsService } from './ai-calls.service';
import { AiUsage } from './ai-usage';
import { ImportPreviewRow, PersonalImportsService } from './personal-imports.service';
import { buildTextRows, CategoryChoice, readSuggestAnswer, readTextAnswer, SUGGEST_SYSTEM_PROMPT, suggestSchema, suggestUserMessage,
  TEXT_SYSTEM_PROMPT, TextFlag, textSchema, textUserMessage } from './text-parse';
import { ParseTextDto, SuggestCategoriesDto } from './dto/personal-import.dto';

export interface ImportTextRow extends Omit<ImportPreviewRow, 'source' | 'reason_key'> {
  occurred_on: string | null; title: string; amount_minor: string | null; amount_parts_minor: string[]; flags: TextFlag[];
  source: ImportPreviewRow['source'] | 'AI'; reason_key: ImportPreviewRow['reason_key'] | 'AI';
}
export interface ParseTextResult { rows: ImportTextRow[]; usage: AiUsage }
export interface SuggestCategoriesResult { suggestions: Array<{ title: string; category_id: string | null }>; usage: AiUsage }

/** Import P2: text to entries, category suggestions and the daily count. Reads only; the text is never stored or logged. */
@Injectable()
export class PersonalImportsAiService {
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService,
    private readonly imports: PersonalImportsService, private readonly llm: LlmService,
    private readonly calls: AiCallsService) {}

  async status(spaceId: string, actorId: string): Promise<{ available: boolean } & AiUsage> {
    const space = await this.prisma.$transaction(tx => this.imports.requireOwnSpace(tx, spaceId, actorId));
    return this.calls.status(actorId, space);
  }

  async parseText(spaceId: string, actorId: string, dto: ParseTextDto): Promise<ParseTextResult> {
    const { space, categories } = await this.context(spaceId, actorId, dto.locale);
    return this.calls.once('TEXT', spaceId, actorId, dto.request_id, [dto.text, dto.locale ?? null], async () => {
      const today = this.spaces.today(space.timezone).toISOString().slice(0, 10);
      const ids = categories.map(category => category.id);
      const { value: entries, usage } = await this.calls.ask(actorId, space, async () => readTextAnswer(await this.llm.completeJson({
        system: TEXT_SYSTEM_PROMPT, schema: textSchema(ids),
        user: textUserMessage({ today, currency: space.currency, categories, text: dto.text }) }), ids));
      const parsed = buildTextRows(entries, { text: dto.text, today, currency: space.currency });
      if (!parsed.length) return { rows: [], usage };
      const classified = await this.imports.classify(spaceId, actorId, parsed.map(row => ({ row: row.row, title: row.title,
        ...(row.occurredOn ? { occurred_on: row.occurredOn } : {}), ...(row.amountMinor ? { amount_minor: row.amountMinor } : {}) })));
      return { usage, rows: parsed.map((row, index): ImportTextRow => {
        const { row: number, ...found } = classified[index];
        // History, then keywords, then the model (spec §6.2).
        const ai = found.source === 'NONE' && row.aiCategoryId
          ? { category_id: row.aiCategoryId, source: 'AI' as const, reason_key: 'AI' as const } : {};
        return { row: number, occurred_on: row.occurredOn, title: row.title, amount_minor: row.amountMinor,
          amount_parts_minor: row.amountPartsMinor, ...found, ...ai, flags: row.flags };
      }) };
    });
  }

  async suggest(spaceId: string, actorId: string, dto: SuggestCategoriesDto): Promise<SuggestCategoriesResult> {
    const { space, categories } = await this.context(spaceId, actorId, dto.locale);
    const titles = [...new Set(dto.titles)];
    return this.calls.once('SUGGEST', spaceId, actorId, dto.request_id, [titles, dto.locale ?? null], async () => {
      const ids = categories.map(category => category.id);
      const { value, usage } = await this.calls.ask(actorId, space, async () => readSuggestAnswer(await this.llm.completeJson({
        system: SUGGEST_SYSTEM_PROMPT, schema: suggestSchema(ids), user: suggestUserMessage({ categories, titles }) }), ids, titles.length));
      return { suggestions: titles.map((title, index) => ({ title, category_id: value[index] })), usage };
    });
  }

  /** The space and the categories the model may choose from. Uncategorized is left out: null already says it. */
  private context(spaceId: string, actorId: string, locale?: string): Promise<{ space: FinancialSpace; categories: CategoryChoice[] }> {
    return this.prisma.$transaction(async tx => {
      const space = await this.imports.requireOwnSpace(tx, spaceId, actorId);
      if (space.status !== 'ACTIVE') throw new ConflictException('SPACE_ARCHIVED');
      const names = locale ?? await resolveUserLocale(tx, actorId);
      const terms = await tx.taxonomyTerm.findMany({ where: { kind: 'CATEGORY', status: 'ACTIVE', id: { not: UNCATEGORIZED_ID },
        scopeKey: { in: ['SYSTEM', `PERSONAL:${actorId}`] } }, orderBy: { id: 'asc' } });
      return { space, categories: terms.map(term => ({ id: term.id, name: localizedTermName(term, names) })) };
    });
  }
}
