"use client";
import { nowrapDate } from '@/shared/i18n/nowrap-date';
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { appFetch } from '@/shared/api/app-fetch';
import { expenseMutationSchema, personalMonthSchema, personalReferenceMutationSchema, type ExpenseMutation, type PersonalMonthEntry, type PersonalReferenceEntry, type PersonalReferenceMutation } from '@/shared/api/personal-expense-contracts';
import { taxonomyTermSchema } from '@/shared/api/taxonomy-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { formatDate } from '@/shared/i18n/format-date';
import { useBrowserClock, useFormatDay } from '@/shared/i18n/use-browser-clock';
import { intlLocale, resolveLocale } from '@/i18n/config';
import { BlockedExpenseDrafts } from '@/shared/drafts/blocked-expense-drafts';
import { clearQuickExpense } from '@/shared/navigation/clear-quick-expense';
import { useQuickAction } from '@/shared/navigation/quick-action';
import { useQuickRequest } from '@/shared/navigation/use-quick-request';
import { useBuddyLines } from '@/shared/buddy/buddy-lines';
import { announceRecordSaved } from '@/shared/buddy/buddy-settings';
import { personalLines } from '@/shared/buddy/page-lines';
import { useRecordLedgerCompanion } from '@/shared/scene/record-ledger-companion';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelDialog } from '@/shared/ui/pixel-dialog';
import { LedgerIcon, NotebookOfflineNotice, PixelNotebook } from '@/shared/ui/pixel-notebook';
import { PixelPanel } from '@/shared/ui/pixel-panel';
import { useToast } from '@/shared/ui/pixel-toast';
import { TaxonomyManager } from '../taxonomy/taxonomy-manager';
import { PersonalBoxForm } from './personal-box-form';
import { readRecent, readRecentRaw } from '../quick-expense/recent-spaces';
import { PersonalExpenseEntry } from './personal-expense-entry';
import { PersonalExpenseForm } from './personal-expense-form';
import { PersonalReferenceForm } from './personal-reference-form';
import type { PersonalPageData } from './personal-queries';
import { useOnline } from './use-online';
import { monthName, monthOf, shiftMonth } from './month-nav';

function chestToday(timezone: string | undefined) {
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)!.value).join('-');
  } catch { return new Date().toISOString().slice(0, 10); }
}

const noSubscription = () => () => undefined;

/** `expense` (a link from the analysis page) opens that record's edit dialog, or finds its row in an archived chest. */
/** `entry="text"` opens the dialog on the sentence; `preferRecentChest` (the app shortcut names no chest) picks the last one used. */
export function PersonalPage({ data, quick: requested = false, entry: requestedEntry, preferRecentChest = false, expense }: {
  data: PersonalPageData; quick?: boolean; entry?: 'text'; expense?: string; preferRecentChest?: boolean;
}) {
  const t = useTranslations('personal');
  const common = useTranslations('common');
  const form = useTranslations('expenseForm');
  const nav = useTranslations('nav');
  const analysis = useTranslations('analysis');
  const say = useTranslations('buddy.say');
  const formatMoney = useFormatMoney();
  const formatDay = useFormatDay();
  const appLocale = resolveLocale(useLocale());
  const locale = intlLocale(appLocale);
  const clock = useBrowserClock();
  const router = useRouter();
  const quick = useQuickRequest(requested);
  const entry = quick ? requestedEntry : undefined;
  const [monthData, setMonthData] = useState(data.monthData);
  const [terms, setTerms] = useState(data.terms);
  const linked = expense ? data.monthData?.items.find(item => item.id === expense && item.entry_type === 'MANUAL') : undefined;
  const [dialog, setDialog] = useState<'box' | 'expense' | 'reference' | 'taxonomy' | 'delete' | 'remove-reference' | null>(
    (quick || linked) && data.selected?.status === 'ACTIVE' ? 'expense' : null,
  );
  const [editing, setEditing] = useState<PersonalMonthEntry | undefined>(linked);
  const { toast, showToast: setNotice } = useToast();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const deleteAttempt = useRef({ fingerprint: '', id: '' });
  const referenceRemoveAttempt = useRef({ fingerprint: '', id: '' });
  const previousQuick = useRef(quick);
  const online = useOnline();
  const { celebrate, companion, preload } = useRecordLedgerCompanion();
  const space = data.selected;
  useEffect(() => {
    if (quick && !previousQuick.current && space?.status === 'ACTIVE') {
      setEditing(undefined);
      setDialog('expense');
    }
    previousQuick.current = quick;
  }, [quick, space?.status]);
  useQuickAction(space?.status === 'ACTIVE' && monthData != null, () => { setEditing(undefined); setDialog('expense'); });
  useEffect(() => {
    if (!expense) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('expense');
    // An archived chest has no edit dialog, so the link ends on the row itself.
    const row = document.getElementById(`expense-${expense}`);
    if (!row) setNotice(analysis('entries.missing'));
    else if (space?.status !== 'ACTIVE') { row.scrollIntoView({ block: 'center' }); row.focus({ preventScroll: true }); }
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    // Once per link: the parameter is gone afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expense]);
  // undefined until the browser storage can be read, so the dialog never opens on a chest it is about to leave.
  const recentChest = useSyncExternalStore<string | null | undefined>(noSubscription, () => preferRecentChest && quick
    ? readRecent(readRecentRaw()).find(id => data.spaces.some(item => item.id === id && item.status === 'ACTIVE'
      && item.access === 'PARTICIPANT' && item.mode === 'PERSONAL_EXPENSES')) ?? null : null, () => preferRecentChest ? undefined : null);
  const changingChest = recentChest === undefined || (recentChest !== null && recentChest !== space?.id);
  useEffect(() => {
    if (changingChest && recentChest) router.replace(`/app/personal?space=${recentChest}&quick=1${entry ? `&entry=${entry}` : ''}`);
  }, [changingChest, entry, recentChest, router]);
  // Today's AI count: the server's, or a newer one from a sentence sent on this page.
  const [aiUse, setAiUse] = useState({ status: data.ai, used: data.ai?.used ?? 0 });
  const aiUsed = aiUse.status === data.ai ? aiUse.used : data.ai?.used ?? 0;
  useEffect(() => {
    if (dialog === 'expense' && !editing) preload();
  }, [dialog, editing, preload]);
  const money = (minor: string) => formatMoney(minor, monthData?.currency ?? 'TWD');
  // U7: "next" stops at the reader's current month (browser timezone; the chest's until the browser clock is known).
  const currentMonth = monthOf(clock?.today ?? chestToday(space?.timezone));
  const previousMonth = monthData ? shiftMonth(monthData.month, -1) : undefined;
  const nextMonth = monthData ? shiftMonth(monthData.month, 1) : undefined;
  const writable = space?.status === 'ACTIVE';
  function openRecord(record: PersonalMonthEntry) { setEditing(record); setError(''); setDialog('expense'); }
  function termName(id: string) {
    const term = terms.find(item => item.id === id);
    return terms.find(item => item.id === term?.canonical_id)?.name ?? term?.name ?? t('uncategorized');
  }
  // Fix round 4: month entries carry the account-locale name; prefer the interface-locale term (group-only terms keep the API name).
  function categoryName(id: string, fallback: string) {
    return terms.find(item => item.id === id)?.name ?? fallback;
  }
  useBuddyLines('personal', personalLines(say, { month: monthData, currentMonth, today: clock?.today, categoryName,
    day: value => formatDate(value, locale, clock?.today) }));
  async function refresh() {
    if (!space || !monthData) return null;
    const [month, categories, tags] = await Promise.all([
      appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-expenses?month=${monthData.month}`, { method: 'GET' }),
      appFetch<{ data: unknown }>(`/api/app/me/taxonomy?kind=CATEGORY&include_inactive=true&locale=${appLocale}`, { method: 'GET' }),
      appFetch<{ data: unknown }>(`/api/app/me/taxonomy?kind=TAG&include_inactive=true&locale=${appLocale}`, { method: 'GET' }),
    ]);
    const latest = personalMonthSchema.parse(month.data);
    const latestTerms = [...taxonomyTermSchema.array().parse(categories.data), ...taxonomyTermSchema.array().parse(tags.data)];
    setMonthData(latest); setTerms(latestTerms); setError(''); return latest;
  }
  async function saved(result: ExpenseMutation, creating = false) {
    if (creating) closeExpense();
    else { setDialog(null); setEditing(undefined); }
    setNotice(result.record.status === 'DELETED' ? t('deleted', { title: result.record.title }) : t('saved', { title: result.record.title, amount: money(result.record.amount_minor) }));
    const { record } = result;
    if (creating && record.status !== 'DELETED') {
      celebrate({ context: 'personal', record });
      announceRecordSaved();
    }
    try { await refresh(); } catch { setError(t('refreshAfterSaveFailed')); }
  }
  function closeExpense() {
    if (!editing) clearQuickExpense();
    // Opened by a link there was no button to give focus back to: use the record's row.
    if (editing && editing.id === expense) window.setTimeout(() => document.getElementById(`expense-${expense}`)?.querySelector('button')?.focus(), 0);
    setDialog(null); setEditing(undefined);
  }
  async function referenceSaved(result: PersonalReferenceMutation) {
    setDialog(null); setEditing(undefined);
    setNotice(result.reference.status === 'REMOVED' ? t('linkRemoved') : t('privateDetailsSaved'));
    try { await refresh(); } catch { setError(t('refreshAfterSaveFailed')); }
  }
  async function reload() {
    setBusy(true);
    try {
      const latest = await refresh();
      if (editing && latest) {
        const record = latest.items.find(item => item.id === editing.id);
        if (record) setEditing(record);
        else { setDialog(null); setEditing(undefined); setNotice(t('listRefreshed')); }
      }
    } catch { setError(t('reloadFailed')); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!space || !editing || editing.entry_type !== 'MANUAL' || busy || !online) return;
    const fingerprint = `${editing.id}:${editing.version}`;
    if (deleteAttempt.current.fingerprint !== fingerprint) deleteAttempt.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true); setError('');
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-expenses/${editing.id}/delete`, {
        method: 'POST', body: JSON.stringify({ version: editing.version, request_id: deleteAttempt.current.id }),
      });
      await saved(expenseMutationSchema.parse(response.data));
    } catch { setError(t('deleteUnconfirmed')); }
    finally { setBusy(false); }
  }
  async function removeReference() {
    if (!space || !editing || editing.entry_type !== 'SHARED_REFERENCE' || busy || !online) return;
    const fingerprint = `${editing.id}:${editing.version}`;
    if (referenceRemoveAttempt.current.fingerprint !== fingerprint) referenceRemoveAttempt.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true); setError('');
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-references/${editing.id}/remove`, {
        method: 'POST', body: JSON.stringify({ version: editing.version, request_id: referenceRemoveAttempt.current.id }),
      });
      await referenceSaved(personalReferenceMutationSchema.parse(response.data));
    } catch { setError(t('removeUnconfirmed')); }
    finally { setBusy(false); }
  }
  async function more() {
    if (!space || !monthData?.next_cursor || busy) return;
    setBusy(true);
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-expenses?month=${monthData.month}&cursor=${monthData.next_cursor}`, { method: 'GET' });
      const next = personalMonthSchema.parse(response.data);
      if (next.view_version !== monthData.view_version) { await refresh(); setNotice(t('firstPageReloaded')); }
      else setMonthData({ ...next, items: [...monthData.items, ...next.items] });
    } catch { setError(t('moreFailed')); }
    finally { setBusy(false); }
  }
  const expenseOpen = dialog === 'expense' && !changingChest;
  const expenseForm = space && { actorUserId: space.owner_user_id!, spaceId: space.id, spaceVersion: monthData?.space_version ?? space.version,
    writable: space.status === 'ACTIVE', currency: space.currency, timezone: space.timezone, terms, onSaved: (result: ExpenseMutation) => void saved(result, !editing) };
  return <div className="personal-page">
    <header className="personal-heading"><div><h1>{nav('chests')}</h1></div>
      <PixelButton emphasis="secondary" onClick={() => setDialog('box')}>{t('addChest')}</PixelButton></header>
    {space && space.status !== 'ACTIVE' && <BlockedExpenseDrafts actorUserId={space.owner_user_id!} groupId={null} spaceId={space.id}
      mode="PERSONAL_EXPENSES" spaceVersion={space.version} />}
    {error && <div role="alert"><p>{error}</p><PixelButton emphasis="secondary" onClick={() => void reload()} disabled={busy || !online}>{common('reload')}</PixelButton></div>}
    {!space || !monthData ? <PixelPanel><h2>{t('firstChest')}</h2><p>{t('firstChestIntro')}</p></PixelPanel> : <>
      <div className="personal-controls">
        <label className="pixel-field">{t('currentChest')}<select className="pixel-field__input" value={space.id} onChange={e => router.push(`/app/personal?space=${e.target.value}&month=${monthData.month}`)}>
          {data.spaces.map(item => <option value={item.id} key={item.id}>{item.name}{item.access === 'PARTICIPANT' ? t('withCurrency', { currency: item.currency }) : ''}{item.status === 'ARCHIVED' ? t('archivedSuffix') : ''}</option>)}
        </select></label>
        <div className="personal-month">
          <PixelButton type="button" emphasis="secondary" className="personal-month__previous" aria-label={t('previousMonthLabel', { month: monthName(previousMonth!, locale) })}
            onClick={() => router.push(`/app/personal?space=${space.id}&month=${previousMonth}`)}>{t('previousMonth')}</PixelButton>
          <label className="pixel-field">{t('month')}<input className="pixel-field__input" type="month" value={monthData.month} max={currentMonth} onChange={e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) router.push(`/app/personal?space=${space.id}&month=${e.target.value}`); }} /></label>
          <PixelButton type="button" emphasis="secondary" className="personal-month__next" aria-label={t('nextMonthLabel', { month: monthName(nextMonth!, locale) })}
            disabled={nextMonth! > currentMonth} onClick={() => router.push(`/app/personal?space=${space.id}&month=${nextMonth}`)}>{t('nextMonth')}</PixelButton>
        </div>
      </div>
      <PixelNotebook className="personal-summary summary-notebook" titleId="personal-summary-title">
        <div className="personal-total">
          <h2 id="personal-summary-title">{t.rich('monthlySpending', {
            nowrap: nowrapDate,
            month: () => <>{monthData.month}</>,
            currency: () => <>{monthData.currency}</>,
          })}</h2>
          <strong data-testid="monthly-spending">{money(monthData.spending_minor)}</strong>
        </div>
        <div>{monthData.categories.length ? <ul className="personal-breakdown">{monthData.categories.map(category => <li key={category.category_id}><span>{categoryName(category.category_id, category.category_name)}</span><strong>{money(category.spending_minor)}</strong></li>)}</ul> : <p>{t('noExpenses')}</p>}</div>
      </PixelNotebook>
      <PixelNotebook titleId="personal-records-title"><div className="personal-heading"><h2 id="personal-records-title">{t('dailyExpenses')}</h2><div className="personal-record-actions">{writable
          ? <Link className="pixel-button" data-emphasis="secondary" data-focus-ring="visible" href={`/app/personal/import?space=${space.id}`}>{t('importExpenses')}</Link>
          : <PixelButton emphasis="secondary" disabled>{t('importExpenses')}</PixelButton>}</div></div>
        {!online && <NotebookOfflineNotice />}
        <ul className="notebook-list personal-records">{monthData.items.map(record => {
          // U8: a manual expense in an open chest is edited by clicking its row; delete lives in the edit dialog.
          const open = record.entry_type === 'MANUAL' && writable;
          return <li key={record.id} id={`expense-${record.id}`} tabIndex={record.id === expense ? -1 : undefined} className={open ? 'notebook-row notebook-row--open' : 'notebook-row'}><LedgerIcon name="event-expense" /><div>{record.entry_type === 'SHARED_REFERENCE' && <div className="personal-record-source"><span className="personal-source-badge">{t('sharedSource')}</span>{record.source_locked && <span className="personal-lock-badge notebook-secondary"><LedgerIcon name="status-lock" size={32} />{t('sourceLocked')}</span>}</div>}
          <time dateTime={record.occurred_on}>{record.entry_type === 'MANUAL' ? t.rich('expenseDate', { nowrap: nowrapDate, date: () => <>{formatDay(record.occurred_on)}</> }) : t.rich('referenceDate', { date: formatDay(record.occurred_on), nowrap: nowrapDate })}</time>
          <h3>{open ? <button type="button" className="notebook-row__open" aria-label={t('editExpenseLabel', { title: record.title })} onClick={() => openRecord(record)}>{record.title}</button> : record.title}</h3><p>{categoryName(record.category_id, record.category_name)}{record.tag_ids.map(id => t('withTag', { tag: termName(id) })).join('')}</p>{record.note && <p>{record.note}</p>}</div><div className="notebook-amount"><strong>{money(record.amount_minor)}</strong>
          {record.entry_type === 'MANUAL' ? !writable && <div><button type="button" className="mimic-text-button" disabled aria-label={t('editExpenseLabel', { title: record.title })}>{common('edit')}</button>
          <PixelButton emphasis="danger" disabled aria-label={t('deleteExpenseLabel', { title: record.title })}>{common('delete')}</PixelButton></div> : <div><button type="button" className="mimic-text-button" disabled={!writable} aria-label={t('editDetailsLabel', { title: record.title })} onClick={() => { setEditing(record); setDialog('reference'); }}>{t('editDetails')}</button>
          <button type="button" className="mimic-text-button" disabled={!writable} aria-label={t('removeLinkLabel', { title: record.title })} onClick={() => { setEditing(record); setError(''); setDialog('remove-reference'); }}>{t('removeLink')}</button></div>}
        </div></li>;
        })}</ul>
        {monthData.next_cursor && <PixelButton emphasis="secondary" onClick={() => void more()} disabled={busy || !online}>{common('loadMore')}</PixelButton>}
      </PixelNotebook>
      <PixelButton emphasis="secondary" onClick={() => setDialog('taxonomy')}>{t('manageTaxonomy')}</PixelButton>
    </>}
    <PixelDialog open={dialog === 'box'} title={t('addPersonalChest')} onClose={() => setDialog(null)} closeLabel={common('close')}>
      {dialog === 'box' && <PersonalBoxForm onCreated={created => { setDialog(null); router.push(`/app/personal?space=${created.id}`); }} />}
    </PixelDialog>
    <PixelDialog open={expenseOpen} className="expense-dialog" title={editing ? t('editExpense') : t('record')} onClose={closeExpense} closeLabel={common('close')}>
      {expenseOpen && expenseForm && (!editing && data.ai?.available ? <PersonalExpenseEntry key="new" {...expenseForm} startWithText={entry === 'text'}
        remaining={Math.max(0, data.ai.limit - aiUsed)} onUsed={used => setAiUse({ status: data.ai, used })} aiLimit={data.ai.limit} onCancel={closeExpense} />
        : <PersonalExpenseForm key={editing ? `${editing.id}:${editing.version}` : 'new'} {...expenseForm}
        record={editing?.entry_type === 'MANUAL' ? editing : undefined}
        onDelete={editing?.entry_type === 'MANUAL' ? () => { setError(''); setDialog('delete'); } : undefined}
        onReload={async () => (await refresh())?.items.find(item => item.id === editing?.id && item.entry_type === 'MANUAL') as Extract<PersonalMonthEntry, { entry_type: 'MANUAL' }> | undefined} />)}
    </PixelDialog>
    <PixelDialog open={dialog === 'reference'} title={t('editSharedDetails')} onClose={() => setDialog(null)} closeLabel={common('close')}>
      {dialog === 'reference' && space && editing?.entry_type === 'SHARED_REFERENCE' && <PersonalReferenceForm key={`${editing.id}:${editing.version}`} spaceId={space.id} reference={editing} terms={terms} onSaved={result => void referenceSaved(result)} onReload={async () => (await refresh())?.items.find((item): item is PersonalReferenceEntry => item.id === editing.id && item.entry_type === 'SHARED_REFERENCE')} />}
    </PixelDialog>
    <PixelDialog open={dialog === 'taxonomy'} title={t('manageTaxonomy')} onClose={() => setDialog(null)} closeLabel={common('close')}>
      {dialog === 'taxonomy' && <TaxonomyManager terms={terms} onChanged={() => void reload()} />}
    </PixelDialog>
    <PixelDialog open={dialog === 'delete'} title={t('deleteTitle')} onClose={() => setDialog(null)} closeDisabled={busy} closeLabel={common('close')}>
      <p>{t.rich('deleteDescription', {
        title: () => <>{editing?.title}</>,
        amount: () => <>{editing && money(editing.amount_minor)}</>,
      })}</p>
      {error && <p role="alert">{error}</p>}
      <PixelButton emphasis="danger" onClick={() => void remove()} disabled={busy || !online}>{t('confirmDelete')}</PixelButton>
      <PixelButton type="button" emphasis="secondary" onClick={() => { setError(''); setDialog('expense'); }} disabled={busy}>{form('cancel')}</PixelButton>
      {error && <PixelButton emphasis="secondary" onClick={() => void reload()} disabled={busy || !online}>{common('loadLatest')}</PixelButton>}
    </PixelDialog>
    <PixelDialog open={dialog === 'remove-reference'} title={t('removeTitle')} onClose={() => setDialog(null)} closeDisabled={busy} closeLabel={common('close')}>
      <p>{t.rich('removeDescription', { title: () => <>{editing?.title}</> })}</p>
      {error && <p role="alert">{error}</p>}
      <PixelButton emphasis="danger" onClick={() => void removeReference()} disabled={busy || !online}>{t('confirmRemove')}</PixelButton>
      <PixelButton type="button" emphasis="secondary" onClick={() => setDialog(null)} disabled={busy}>{form('cancel')}</PixelButton>
      {error && <PixelButton emphasis="secondary" onClick={() => void reload()} disabled={busy || !online}>{common('loadLatest')}</PixelButton>}
    </PixelDialog>
    {companion}
    {toast}
  </div>;
}
