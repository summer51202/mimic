import 'server-only';
import { z } from 'zod';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';
import { analysisEntriesSchema, analysisSchema, type Analysis } from '@/shared/api/analysis-contracts';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { ApiError } from '@/shared/api/errors';
import { loadCategoryNames } from '@/shared/i18n/taxonomy-locale';
import { analysisQuery, honoursCurrency, type AnalysisParams } from './analysis-params';

/** The preferred currency where it applies to this period, otherwise the period's own default. */
async function readPreferred(read: (currency?: string) => Promise<Analysis>, prefer: string) {
  try {
    const data = await read(prefer);
    if (honoursCurrency(data.currency_counts, prefer)) return data;
  } catch (error) { if (!(error instanceof ApiError && error.status === 400)) throw error; }
  return read();
}

/** Only the key of the remembered currency: without it the page works, it just does not remember. */
async function readUserId() {
  try { return z.object({ id: z.string().uuid() }).parse(await authenticatedServerApi('/me', { method: 'GET' })).id; }
  catch { return null; }
}

export async function loadAnalysis(params: AnalysisParams) {
  const locale = `&locale=${encodeURIComponent(resolveLocale(await getLocale()))}`;
  const read = async (currency?: string) => analysisSchema.parse(await authenticatedServerApi(`/me/analysis?${analysisQuery({ ...params, currency })}&detail=2${locale}`, { method: 'GET' }));
  // The answer names only this period's categories; bars of earlier periods hold others.
  const [data, userId, names] = await Promise.all([params.currency || !params.prefer ? read(params.currency) : readPreferred(read, params.prefer), readUserId(), loadCategoryNames()]);
  if (!params.category) return { data, entries: null, userId, names };
  // The list follows what the page shows, the default currency included.
  const query = analysisQuery({ ...params, anchor: data.range.start, currency: data.currency });
  return { data, userId, names, entries: analysisEntriesSchema.parse(
    await authenticatedServerApi(`/me/analysis/entries?${query}${locale}&category_id=${params.category}`, { method: 'GET' })) };
}
