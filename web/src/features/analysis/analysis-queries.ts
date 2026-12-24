import 'server-only';
import { z } from 'zod';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';
import { analysisEntriesSchema, analysisSchema, type Analysis } from '@/shared/api/analysis-contracts';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { ApiError } from '@/shared/api/errors';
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
  const read = async (currency?: string) => analysisSchema.parse(await authenticatedServerApi(`/me/analysis?${analysisQuery({ ...params, currency })}${locale}`, { method: 'GET' }));
  const [data, userId] = await Promise.all([params.currency || !params.prefer ? read(params.currency) : readPreferred(read, params.prefer), readUserId()]);
  if (!params.category) return { data, entries: null, userId };
  // The list follows what the page shows, the default currency included.
  const query = analysisQuery({ ...params, anchor: data.range.start, currency: data.currency });
  return { data, userId, entries: analysisEntriesSchema.parse(
    await authenticatedServerApi(`/me/analysis/entries?${query}${locale}&category_id=${params.category}`, { method: 'GET' })) };
}
