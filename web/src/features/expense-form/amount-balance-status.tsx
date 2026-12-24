"use client";
import { useTranslations } from 'next-intl';
import { useFormatMoney } from '@/shared/i18n/format';
import { PixelButton } from '@/shared/ui/pixel-button';
import { minorToInput } from '@/shared/finance/minor-to-input';
import { amountBalance } from './amount-balance';

/** Live remaining/over/exact line for a block of amount fields, with a one-click fill when exactly one field is empty. */
export function AmountBalanceStatus({ total, values, ids, currency, nameFor, disabled = false, onFill }: {
  total: string; values: Readonly<Record<string, string | undefined>>; ids: readonly string[]; currency: string;
  nameFor: (id: string) => string; disabled?: boolean; onFill: (id: string, value: string) => void;
}) {
  const t = useTranslations('expenseForm');
  const formatMoney = useFormatMoney();
  const balance = amountBalance(total, values, ids, currency);
  const amount = balance ? formatMoney(balance.differenceMinor, currency) : '';
  const fillId = balance?.state === 'SHORT' && balance.emptyIds.length === 1 ? balance.emptyIds[0] : undefined;
  return <div className="expense-balance">
    <p role="status" aria-live="polite" className="expense-balance__status" data-state={balance?.state}>
      {balance && (balance.state === 'SHORT' ? t('balanceShort', { amount })
        : balance.state === 'OVER' ? t('balanceOver', { amount }) : t('balanceExact'))}
    </p>
    {fillId && balance && <PixelButton type="button" emphasis="secondary" disabled={disabled}
      onClick={() => onFill(fillId, minorToInput(balance.differenceMinor, currency))}>
      {t('fillRemaining', { amount, name: nameFor(fillId) })}
    </PixelButton>}
  </div>;
}
