import { createHash, randomUUID } from 'crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { FinancialSpace, ImportBatch, ImportSourceKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { lockFinancialSpace } from '../financial-spaces/financial-space-lock';
import { TaxonomyService } from '../taxonomy/taxonomy.service';
import { ExpenseRecordsService } from '../expense-records/expense-records.service';
import { resolveCanonical } from '../taxonomy/taxonomy-policy';
import { UNCATEGORIZED_ID } from '../taxonomy/system-taxonomy';
import { matchImportKeyword } from './import-keywords';
import { pickHistory, similarTitles } from './import-matching';
import { checkImportRow, ImportRateLimiter, ImportRowValue } from './import-rows';
import { CreatePersonalImportDto, PreviewImportRowDto, PreviewPersonalImportDto, UndoPersonalImportDto } from './dto/personal-import.dto';

type Tx = Prisma.TransactionClient;
export const IMPORT_UNDO_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 365;
const MAX_TAGS = 20;

export interface ImportPreviewRow {
  row: number; category_id: string; tag_ids: string[]; source: 'HISTORY' | 'KEYWORD' | 'NONE';
  reason_key: 'HISTORY_EXACT' | 'HISTORY_PREFIX' | 'KEYWORD' | 'NONE'; reason_params: Record<string, string>;
  duplicate_of?: { expense_id: string; occurred_on: string; title: string; amount_minor: string };
}
export interface ImportBatchProjection {
  id: string; created_at: string; row_count: number; total_minor: string; source: { kind: ImportSourceKind; name: string };
  undone_at: string | null; active_count: number; undo_until: string;
}
export interface ImportCreateResult { batch: ImportBatchProjection; expense_ids: string[] }
export interface ImportUndoResult { batch: ImportBatchProjection; deleted_count: number }

@Injectable()
export class PersonalImportsService {
  private readonly limiter = new ImportRateLimiter();
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService,
    private readonly taxonomy: TaxonomyService, private readonly records: ExpenseRecordsService) {}

  async requireOwnSpace(tx: Tx, spaceId: string, actorId: string) {
    const { space } = await this.spaces.requireParticipant(tx, spaceId, actorId);
    if (space.mode !== 'PERSONAL_EXPENSES' || space.ownerUserId !== actorId) throw new ConflictException('SPACE_MODE_MISMATCH');
    return space;
  }

  private project(batch: ImportBatch, activeCount: number): ImportBatchProjection {
    return { id: batch.id, created_at: batch.createdAt.toISOString(), row_count: batch.rowCount,
      total_minor: batch.totalMinor.toString(), source: { kind: batch.sourceKind, name: batch.sourceName },
      undone_at: batch.undoneAt?.toISOString() ?? null, active_count: activeCount,
      undo_until: new Date(batch.createdAt.getTime() + IMPORT_UNDO_DAYS * DAY_MS).toISOString() };
  }

  /** Spec §6 and §7.1: classify and flag possible duplicates. Reads only. */
  preview(spaceId: string, actorId: string, dto: PreviewPersonalImportDto): Promise<{ rows: ImportPreviewRow[] }> {
    if (!this.limiter.take(actorId)) throw new HttpException('IMPORT_RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS);
    return this.classify(spaceId, actorId, dto.rows).then(rows => ({ rows }));
  }

  /** History, then keywords, then uncategorized, plus possible duplicates; shared by the preview and by text entries (import P2). */
  classify(spaceId: string, actorId: string, input: PreviewImportRowDto[]): Promise<ImportPreviewRow[]> {
    return this.prisma.$transaction(async tx => {
      const space = await this.requireOwnSpace(tx, spaceId, actorId);
      if (space.status !== 'ACTIVE') throw new ConflictException('SPACE_ARCHIVED');
      const terms = await tx.taxonomyTerm.findMany({ where: { scopeKey: { in: ['SYSTEM', `PERSONAL:${actorId}`] } } });
      const termMap = new Map(terms.map(term => [term.id, term]));
      const active = (id: string, kind: 'CATEGORY' | 'TAG') => {
        if (!termMap.has(id)) return null;
        const canonical = termMap.get(resolveCanonical(id, termMap))!;
        return canonical.kind === kind && canonical.status === 'ACTIVE' ? canonical.id : null;
      };
      const bySystemKey = new Map(terms.filter(term => term.systemKey).map(term => [term.systemKey!, term]));
      const since = new Date(this.spaces.today(space.timezone).getTime() - HISTORY_DAYS * DAY_MS);
      const history = (await tx.expenseRecord.findMany({
        where: { createdById: actorId, status: 'ACTIVE', occurredOn: { gte: since },
          space: { mode: 'PERSONAL_EXPENSES', ownerUserId: actorId } },
        select: { title: true, categoryId: true, tags: { select: { tagId: true } } },
        orderBy: [{ occurredOn: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }], take: 5000,
      })).map(record => ({ title: record.title, categoryId: record.categoryId, tagIds: record.tags.map(tag => tag.tagId) }));
      const dated = input.filter(row => row.occurred_on && row.amount_minor);
      const dates = [...new Set(dated.map(row => row.occurred_on!))].filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date));
      const existing = dates.length ? await tx.expenseRecord.findMany({
        where: { spaceId, status: 'ACTIVE', occurredOn: { in: dates.map(date => new Date(`${date}T00:00:00.000Z`)).filter(d => Number.isFinite(d.valueOf())) } },
        select: { id: true, title: true, amountMinor: true, occurredOn: true }, orderBy: [{ occurredOn: 'desc' }, { id: 'asc' }],
      }) : [];
      const tagList = (ids: string[]) => [...new Set(ids.map(id => active(id, 'TAG')).filter((id): id is string => id !== null))].slice(0, MAX_TAGS);
      return input.map((row): ImportPreviewRow => {
        const found = pickHistory(row.title, history, record => active(record.categoryId, 'CATEGORY') !== null);
        let result: ImportPreviewRow;
        if (found) {
          result = { row: row.row, category_id: active(found.record.categoryId, 'CATEGORY')!, tag_ids: tagList(found.record.tagIds),
            source: 'HISTORY', reason_key: found.kind === 'EXACT' ? 'HISTORY_EXACT' : 'HISTORY_PREFIX', reason_params: { title: found.record.title } };
        } else {
          const match = matchImportKeyword(row.title);
          const category = match && bySystemKey.get(match.entry.category);
          if (match && category && active(category.id, 'CATEGORY')) {
            result = { row: row.row, category_id: active(category.id, 'CATEGORY')!,
              tag_ids: tagList(match.entry.tags.map(key => bySystemKey.get(key)?.id).filter((id): id is string => !!id)),
              source: 'KEYWORD', reason_key: 'KEYWORD', reason_params: { keyword: match.keyword } };
          } else {
            result = { row: row.row, category_id: UNCATEGORIZED_ID, tag_ids: [], source: 'NONE', reason_key: 'NONE', reason_params: {} };
          }
        }
        if (row.occurred_on && row.amount_minor) {
          const duplicate = existing.find(record => record.occurredOn.toISOString().slice(0, 10) === row.occurred_on &&
            record.amountMinor.toString() === row.amount_minor && similarTitles(row.title, record.title));
          if (duplicate) result.duplicate_of = { expense_id: duplicate.id, occurred_on: row.occurred_on, title: duplicate.title,
            amount_minor: duplicate.amountMinor.toString() };
        }
        return result;
      });
    }, { isolationLevel: 'RepeatableRead', timeout: 30_000, maxWait: 10_000 });
  }

  /** Spec §7.2: one transaction, all rows or none; a resend of the same request_id returns the first result. */
  async create(spaceId: string, actorId: string, dto: CreatePersonalImportDto): Promise<ImportCreateResult> {
    const payloadHash = createHash('sha256').update(JSON.stringify(['IMPORT', dto.source, dto.rows])).digest('hex');
    try {
      return await this.prisma.$transaction(async tx => {
        await this.taxonomy.lockScope(tx, actorId, null);
        await lockFinancialSpace(tx, spaceId, null);
        const space = await this.requireOwnSpace(tx, spaceId, actorId);
        const replay = await this.replay(tx, spaceId, actorId, dto.request_id, payloadHash);
        if (replay) return replay;
        if (space.status !== 'ACTIVE') throw new ConflictException('SPACE_ARCHIVED');
        return this.write(tx, space, actorId, dto, payloadHash);
      }, { timeout: 60_000, maxWait: 10_000 });
    } catch (error) {
      // Two concurrent first sends: the loser of the unique index replays the winner.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const replay = await this.prisma.$transaction(tx => this.replay(tx, spaceId, actorId, dto.request_id, payloadHash));
        if (replay) return replay;
      }
      throw error;
    }
  }

  private async replay(tx: Tx, spaceId: string, actorId: string, requestId: string, payloadHash: string) {
    const existing = await tx.importBatch.findUnique({ where: { spaceId_requestId: { spaceId, requestId } } });
    if (!existing) return null;
    if (existing.actorId !== actorId || existing.payloadHash !== payloadHash) throw new ConflictException('IDEMPOTENCY_KEY_REUSED');
    return existing.response as unknown as ImportCreateResult;
  }

  private async write(tx: Tx, space: FinancialSpace, actorId: string, dto: CreatePersonalImportDto, payloadHash: string) {
    const today = this.spaces.today(space.timezone);
    const resolve = await this.taxonomy.selectionResolver(tx, space, actorId);
    const failures: Array<{ index: number; code: string }> = [];
    const values: Array<ImportRowValue & { categoryId: string }> = [];
    dto.rows.forEach((raw, index) => {
      const checked = checkImportRow(raw, today);
      if (!checked.ok) { failures.push({ index, code: checked.code }); return; }
      try {
        const selection = resolve(checked.value.categoryId, checked.value.tagIds);
        values.push({ ...checked.value, ...selection });
      } catch (error) {
        failures.push({ index, code: error instanceof HttpException ? String(error.message) : 'TAXONOMY_SELECTION_INVALID' });
      }
    });
    if (failures.length) throw new BadRequestException({ message: 'IMPORT_ROWS_INVALID', error: 'Bad Request', statusCode: 400, rows: failures });
    const batchId = randomUUID();
    const ids = values.map(() => randomUUID());
    const total = values.reduce((sum, value) => sum + value.amountMinor, 0n);
    if (total > 9223372036854775807n) throw new BadRequestException('EXPENSE_AMOUNT_INVALID');
    const batch = await tx.importBatch.create({ data: { id: batchId, spaceId: space.id, actorId, sourceKind: dto.source.kind,
      sourceName: dto.source.name.trim(), rowCount: values.length, totalMinor: total, requestId: dto.request_id, payloadHash, response: {} } });
    await tx.expenseRecord.createMany({ data: values.map((value, i) => ({ id: ids[i], spaceId: space.id, amountMinor: value.amountMinor,
      occurredOn: value.occurredOn, title: value.title, note: value.note, categoryId: value.categoryId,
      createdById: actorId, updatedById: actorId, importBatchId: batchId })) });
    const tagRows = values.flatMap((value, i) => value.tagIds.map(tagId => ({ expenseId: ids[i], tagId })));
    if (tagRows.length) await tx.expenseRecordTag.createMany({ data: tagRows });
    const created = await tx.expenseRecord.findMany({ where: { id: { in: ids } }, include: { tags: true } });
    const byId = new Map(created.map(record => [record.id, this.records.project(record, space.currency)]));
    await tx.spaceAuditEvent.createMany({ data: ids.map(id => ({ spaceId: space.id, actorUserId: actorId, action: 'EXPENSE_CREATED' as const,
      before: Prisma.DbNull, after: JSON.parse(JSON.stringify(byId.get(id))) })) });
    // Same as one record at a time: the space version moves once and the first formal record is noted. No milestone.
    await tx.financialSpace.update({ where: { id: space.id }, data: { version: { increment: 1 },
      ...(space.firstFormalRecordAt === null ? { firstFormalRecordAt: new Date() } : {}) } });
    const result: ImportCreateResult = { batch: this.project(batch, ids.length), expense_ids: ids };
    await tx.importBatch.update({ where: { id: batchId }, data: { response: JSON.parse(JSON.stringify(result)) } });
    return result;
  }

  /** Spec §7.3: the last 30 days, newest first, with the count of records still ACTIVE. */
  list(spaceId: string, actorId: string): Promise<{ batches: ImportBatchProjection[] }> {
    return this.prisma.$transaction(async tx => {
      await this.requireOwnSpace(tx, spaceId, actorId);
      const batches = await tx.importBatch.findMany({ where: { spaceId, createdAt: { gte: new Date(Date.now() - IMPORT_UNDO_DAYS * DAY_MS) } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 });
      const counts = batches.length ? await tx.expenseRecord.groupBy({ by: ['importBatchId'],
        where: { importBatchId: { in: batches.map(batch => batch.id) }, status: 'ACTIVE' }, _count: { _all: true } }) : [];
      const active = new Map(counts.map(count => [count.importBatchId, count._count._all]));
      return { batches: batches.map(batch => this.project(batch, active.get(batch.id) ?? 0)) };
    }, { isolationLevel: 'RepeatableRead' });
  }

  /** Spec §7.4: soft-deletes every record of the batch that is still ACTIVE, including records edited later. */
  undo(spaceId: string, batchId: string, actorId: string, dto: UndoPersonalImportDto): Promise<ImportUndoResult> {
    return this.prisma.$transaction(async tx => {
      await this.taxonomy.lockScope(tx, actorId, null);
      await lockFinancialSpace(tx, spaceId, null);
      const space = await this.requireOwnSpace(tx, spaceId, actorId);
      const batch = await tx.importBatch.findFirst({ where: { id: batchId, spaceId } });
      if (!batch) throw new NotFoundException('IMPORT_BATCH_NOT_FOUND');
      if (batch.undoneAt) return batch.undoResponse as unknown as ImportUndoResult;
      if (space.status !== 'ACTIVE') throw new ConflictException('SPACE_ARCHIVED');
      if (Date.now() - batch.createdAt.getTime() > IMPORT_UNDO_DAYS * DAY_MS) throw new ConflictException('IMPORT_UNDO_EXPIRED');
      const current = await tx.expenseRecord.findMany({ where: { importBatchId: batchId, spaceId, status: 'ACTIVE' }, include: { tags: true },
        orderBy: { id: 'asc' } });
      const ids = current.map(record => record.id);
      if (ids.length) {
        await tx.expenseRecord.updateMany({ where: { id: { in: ids } }, data: { status: 'DELETED', updatedById: actorId, version: { increment: 1 } } });
        const after = new Map((await tx.expenseRecord.findMany({ where: { id: { in: ids } }, include: { tags: true } }))
          .map(record => [record.id, this.records.project(record, space.currency)]));
        await tx.spaceAuditEvent.createMany({ data: current.map(record => ({ spaceId, actorUserId: actorId, action: 'EXPENSE_DELETED' as const,
          before: JSON.parse(JSON.stringify(this.records.project(record, space.currency))), after: JSON.parse(JSON.stringify(after.get(record.id))) })) });
        await tx.financialSpace.update({ where: { id: spaceId }, data: { version: { increment: 1 } } });
      }
      const undone = await tx.importBatch.update({ where: { id: batchId }, data: { undoneAt: new Date(), undoneById: actorId, undoRequestId: dto.request_id } });
      const result: ImportUndoResult = { batch: this.project(undone, 0), deleted_count: ids.length };
      await tx.importBatch.update({ where: { id: batchId }, data: { undoResponse: JSON.parse(JSON.stringify(result)) } });
      return result;
    }, { timeout: 60_000, maxWait: 10_000 });
  }
}

