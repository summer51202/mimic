import 'server-only';
import { getLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/config';
import { analysisEntriesSchema, analysisSchema } from '@/shared/api/analysis-contracts';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { analysisQuery, type AnalysisParams } from './analysis-params';

export async function loadAnalysis(params: AnalysisParams) {
  const locale = `&locale=${encodeURIComponent(resolveLocale(await getLocale()))}`;
  const data = analysisSchema.parse(await authenticatedServerApi(`/me/analysis?${analysisQuery(params)}${locale}`, { method: 'GET' }));
  if (!params.category) return { data, entries: null };
  // The list follows what the page shows, the default currency included.
  const query = analysisQuery({ ...params, anchor: data.range.start, currency: data.currency });
  return { data, entries: analysisEntriesSchema.parse(
    await authenticatedServerApi(`/me/analysis/entries?${query}${locale}&category_id=${params.category}`, { method: 'GET' })) };
}
