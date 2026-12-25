import { useTranslations } from 'next-intl';
import type { Analysis } from '@/shared/api/analysis-contracts';
import { isMoneyCurrency } from '@/shared/finance/money-currencies';
import { useFormatMoney } from '@/shared/i18n/format';
import { wholeUnits } from './analysis-format';

/** The first day with rates. */
const FIRST_RATE_DAY = '2024-03-02';

/** Amounts of the page: converted ones always say that they are approximate, and are shown in whole units. */
export function useAnalysisMoney({ currency, conversion }: Pick<Analysis, 'currency' | 'conversion'>) {
  const t = useTranslations('analysis');
  const formatMoney = useFormatMoney();
  return (minor: string) => conversion ? t('approx', { amount: formatMoney(wholeUnits(minor, currency), currency) }) : formatMoney(minor, currency);
}

/** Nothing could be converted although there should be a rate: the rates are missing, rather than none for that currency or that time. */
export function ratesUnavailable({ conversion, range }: Pick<Analysis, 'conversion' | 'range'>): boolean {
  return !!conversion && range.end >= FIRST_RATE_DAY && conversion.converted_count === 0 && conversion.unconverted.by_currency.some(item => isMoneyCurrency(item.currency));
}
