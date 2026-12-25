'use client';

import { nowrapDate } from '@/shared/i18n/nowrap-date';
import { LedgerIcon } from '@/shared/ui/pixel-notebook';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import type { TaskCenter as TaskCenterData } from '@/shared/api/home-contracts';
import { useBuddyLines } from '@/shared/buddy/buddy-lines';
import { taskLines } from '@/shared/buddy/page-lines';
import { useFormatMoney } from '@/shared/i18n/format';
import { PixelPanel } from '@/shared/ui/pixel-panel';
import { useFormatDay } from '@/shared/i18n/use-browser-clock';
import { useOnline } from '../personal-expenses/use-online';
import { requestMilestoneCheck } from '../milestones/milestone-signal';
import { taskHref } from '@/shared/navigation/task-target';

const taskIcons = {
  POOLED_CONTRIBUTION: 'event-contribution',
  POOLED_REIMBURSEMENT_SEND: 'event-reimbursement',
  POOLED_REIMBURSEMENT_RECEIVE: 'event-reimbursement',
  SHARED_TRANSFER_SEND: 'event-settlement',
  SHARED_TRANSFER_RECEIVE: 'event-settlement',
  POOLED_SHORTFALL: 'event-shortfall',
} satisfies Record<TaskCenterData['items'][number]['kind'], string>;

const tick = [[0, 8], [3, 11], [6, 14], [9, 11], [12, 8], [15, 5], [18, 2], [21, 0]] as const;

export function TaskCenter({ data }: { data: TaskCenterData }) {
  const t = useTranslations('tasks');
  const money = useFormatMoney();
  const formatDay = useFormatDay();
  const online = useOnline();
  useBuddyLines('tasks', taskLines(useTranslations('buddy.say'), data.count));
  // Phase milestones §5.1: every task read may have cleared the quest board.
  useEffect(() => { requestMilestoneCheck(); }, [data.generated_at]);
  return <main className="task-center">
    <h1>{t('title')}</h1>
    {!online && <p className="task-center__state ledger-with-icon" role="status"><LedgerIcon name="status-offline" size={32} />{t('offline')}</p>}
    <PixelPanel className="task-center__summary">
      <p>{t('todo')}</p><strong data-testid="task-count">{data.count}</strong>
      {!data.items.length && <div className="task-center__empty">
        {/* A stepped tick, 3px pixels; it carries no text. */}
        <svg aria-hidden="true" className="task-center__tick" fill="currentColor" height="20" shapeRendering="crispEdges" viewBox="0 0 24 20" width="24">
          {tick.map(([x, y]) => <rect height="6" key={x} width="3" x={x} y={y} />)}
        </svg>
        <p>{t('empty')}</p>
      </div>}
    </PixelPanel>
    {data.items.length > 0 && <section aria-label={t('list')} className="task-center__list">{data.items.map((task) => {
        const urgency = task.urgency === 'ATTENTION' ? t('attention')
          : task.due_on ? t.rich(task.urgency === 'OVERDUE' ? 'overdueDated' : 'todoDated', { date: formatDay(task.due_on), nowrap: nowrapDate })
            : t(task.urgency === 'OVERDUE' ? 'overdue' : 'todo');
        return <Link className={`mimic-card task-card task-card--${task.urgency.toLowerCase()}`} href={taskHref(task)} key={task.id}>
          <div className="task-card__icon"><LedgerIcon eager name={taskIcons[task.kind]} /></div>
          <span className="task-card__urgency">{urgency}</span><h2>{t(`${task.kind}.title`)}</h2>
          <p>{t.rich('cardDetail', {
            name: () => <>{task.space.name}</>,
            detail: () => <>{t(`${task.kind}.detail`)}</>,
          })}</p>
          <strong>{money(task.amount_minor, task.space.currency)}</strong><span aria-hidden="true" className="mimic-text-button">{t('openChest')}</span>
        </Link>;
      })}</section>}
  </main>;
}
