import { analysisPeriodSchema, analysisScopeSchema, type AnalysisPeriod, type AnalysisScope } from '@/shared/api/analysis-contracts';

/** Stands in for a currency: everything in the reader's main one. */
export const CONVERTED = 'CONVERTED';
export const currencyChoice = /^([A-Z]{3}|CONVERTED)$/;

/** `currency` was picked for this address; `prefer` is the reader's usual one, used only where the period has records in it. */
export interface AnalysisParams { period: AnalysisPeriod; anchor?: string; scope: AnalysisScope; currency?: string; prefer?: string; category?: string }
type Raw = Record<string, string | string[] | undefined>;

const one = (value: string | string[] | undefined) => typeof value === 'string' ? value : undefined;
const matching = (value: string | undefined, pattern: RegExp) => value && pattern.test(value) ? value : undefined;

/** The address bar is user input: anything malformed falls back to its default instead of failing the page. */
export function readAnalysisParams(raw: Raw): AnalysisParams {
  return {
    period: analysisPeriodSchema.catch('month').parse(one(raw.period)),
    anchor: matching(one(raw.anchor), /^\d{4}-\d{2}-\d{2}$/),
    scope: analysisScopeSchema.catch('all').parse(one(raw.scope)),
    currency: matching(one(raw.currency), currencyChoice),
    prefer: matching(one(raw.prefer), currencyChoice),
    category: matching(one(raw.category), /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i),
  };
}

/** A preferred currency is used where the period has records in it, or has none in any currency. Converting works wherever there is more than one. */
export function honoursCurrency(counts: ReadonlyArray<{ currency: string; count: number }>, currency: string): boolean {
  if (currency === CONVERTED) return counts.length > 1;
  const own = counts.find(item => item.currency === currency);
  return !!own && (own.count > 0 || counts.every(item => item.count === 0));
}

export function analysisQuery(params: AnalysisParams): string {
  const query = new URLSearchParams({ period: params.period });
  if (params.anchor) query.set('anchor', params.anchor);
  query.set('scope', params.scope);
  if (params.currency) query.set('currency', params.currency);
  return query.toString();
}

export function analysisHref(params: AnalysisParams): string {
  return `/app/analysis?${analysisQuery(params)}${params.prefer && !params.currency ? `&prefer=${params.prefer}` : ''}${params.category ? `&category=${params.category}` : ''}`;
}

/** The day after `day` (YYYY-MM-DD). */
export function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
