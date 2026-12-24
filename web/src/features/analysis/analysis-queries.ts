import 'server-only';
import { z } from 'zod';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';
import { analysisEntriesSchema, analysisSchema, type Analysis } from '@/shared/api/analysis-contracts';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { ApiError } from '@/shared/api/errors';
import { readMainCurrency } from '@/shared/api/money-preferences';
import { loadCategoryNames } from '@/shared/i18n/taxonomy-locale';
import { analysisQuery, CONVERTED, honoursCurrency, type AnalysisParams } from './analysis-params';

type Read = (currency?: string) => Promise<Analysis>;

/** Without a choice: everything converted where the period has records in two currencies or more, otherwise its one currency. */
async function readDefault(read: Read, mainCurrency: Promise<string | null>) {
  const data = await read();
  if (data.currency_counts.filter(item => item.count > 0).length < 2 || !await mainCurrency) return data;
  try { return await read(CONVERTED); } catch (error) { if (error instanceof ApiError && error.status !== 401) return data; throw error; }
}

/** The preferred currency where it applies to this period, otherwise the period's own default. */
async function readPreferred(read: Read, mainCurrency: Promise<string | null>, prefer: string) {
  try {
    const data = await read(prefer);
    if (honoursCurrency(data.currency_counts, prefer)) return data;
  } catch (error) { if (!(error instanceof ApiError && error.status === 400)) throw error; }
  return readDefault(read, mainCurrency);
}

/** Only the key of the remembered currency: without it the page works, it just does not remember. */
async function readUserId() {
  try { return z.object({ id: z.string().uuid() }).parse(await authenticatedServerApi('/me', { method: 'GET' })).id; }
  catch { return null; }
}

export async function loadAnalysis(params: AnalysisParams) {
  const locale = `&locale=${encodeURIComponent(resolveLocale(await getLocale()))}`;
  const read = async (currency?: string) => analysisSchema.parse(await authenticatedServerApi(`/me/analysis?${analysisQuery({ ...params, currency })}&detail=2${locale}`, { method: 'GET' }));
  const main = readMainCurrency();
  const choose = () => params.currency ? read(params.currency) : params.prefer ? readPreferred(read, main, params.prefer) : readDefault(read, main);
  // The answer names only this period's categories; bars of earlier periods hold others.
  const [data, userId, names, mainCurrency] = await Promise.all([choose(), readUserId(), loadCategoryNames(), main]);
  if (!params.category) return { data, entries: null, userId, names, mainCurrency };
  // The list follows what the page shows, the default currency included.
  const query = analysisQuery({ ...params, anchor: data.range.start, currency: data.conversion ? CONVERTED : data.currency });
  return { data, userId, names, mainCurrency, entries: analysisEntriesSchema.parse(
    await authenticatedServerApi(`/me/analysis/entries?${query}${data.conversion ? '&detail=2' : ''}${locale}&category_id=${params.category}`, { method: 'GET' })) };
}
