import 'server-only';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';
import { analysisEntriesSchema, analysisSchema } from '@/shared/api/analysis-contracts';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { readMainCurrency } from '@/shared/api/money-preferences';
import { loadCategoryNames } from '@/shared/i18n/taxonomy-locale';
import { analysisQuery, CONVERTED, type AnalysisParams } from './analysis-params';
import { currencyCookie, rememberedFor } from './currency-memory';

/** Only the owner of the remembered currency: without it the page works, it just does not remember. */
async function readUserId() {
  try { return z.object({ id: z.string().uuid() }).parse(await authenticatedServerApi('/me', { method: 'GET' })).id; }
  catch { return null; }
}

export async function loadAnalysis(params: AnalysisParams) {
  const locale = `&locale=${encodeURIComponent(resolveLocale(await getLocale()))}`;
  const cookie = (await cookies()).get(currencyCookie)?.value;
  const user = readUserId();
  // The API settles on the currency, so the page asks once. Whose cookie it is must be known first.
  const remembered = cookie ? rememberedFor(await user, cookie) : null;
  const prefer = params.currency ? '' : `&prefer=${params.prefer ?? remembered ?? 'AUTO'}`;
  // The answer names only this period's categories; bars of earlier periods hold others.
  const [answer, userId, names, mainCurrency] = await Promise.all([
    authenticatedServerApi(`/me/analysis?${analysisQuery(params)}&detail=2${prefer}${locale}`, { method: 'GET' }), user, loadCategoryNames(), readMainCurrency()]);
  const data = analysisSchema.parse(answer);
  if (!params.category) return { data, entries: null, userId, names, mainCurrency, remembered };
  // The list follows what the page shows, the default currency included.
  const query = analysisQuery({ ...params, anchor: data.range.start, currency: data.conversion ? CONVERTED : data.currency });
  return { data, userId, names, mainCurrency, remembered, entries: analysisEntriesSchema.parse(
    await authenticatedServerApi(`/me/analysis/entries?${query}${data.conversion ? '&detail=2' : ''}${locale}&category_id=${params.category}`, { method: 'GET' })) };
}
