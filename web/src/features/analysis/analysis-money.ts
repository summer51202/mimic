import { useTranslations } from 'next-intl';
import type { Analysis } from '@/shared/api/analysis-contracts';
import { isMoneyCurrency } from '@/shared/finance/money-currencies';
import { useFormatMoney } from '@/shared/i18n/format';

/** Amounts of the page: converted ones always say that they are approximate. */
export function useAnalysisMoney({ currency, conversion }: Pick<Analysis, 'currency' | 'conversion'>) {
  const t = useTranslations('analysis');
  const formatMoney = useFormatMoney();
  return (minor: string) => conversion ? t('approx', { amount: formatMoney(minor, currency) }) : formatMoney(minor, currency);
}

/** Nothing could be converted although the bank lists the currency: there are no rates, rather than none for that currency. */
export function ratesUnavailable({ conversion }: Pick<Analysis, 'conversion'>): boolean {
  return !!conversion && conversion.converted_count === 0 && conversion.unconverted.by_currency.some(item => isMoneyCurrency(item.currency));
}
