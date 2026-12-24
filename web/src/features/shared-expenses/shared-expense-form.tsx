"use client";
import { useTranslations } from 'next-intl';
import { LedgerIcon } from '@/shared/ui/pixel-notebook';
import { useEffect, useImperativeHandle, useMemo, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { appFetch, AppClientError } from '@/shared/api/app-fetch';
import type { TaxonomyTerm } from '@/shared/api/taxonomy-contracts';
import { sharedExpenseMutationSchema, type SharedExpense, type SharedExpenseMutation, type SharedParticipant } from '@/shared/api/shared-finance-contracts';
import { majorToMinorString } from '@/shared/finance/major-to-minor';
import { DraftRecovery } from '@/shared/drafts/draft-recovery';
import type { DraftLoadResult, SharedExpenseDraftPayload } from '@/shared/drafts/expense-draft';
import { useExpenseDraft } from '@/shared/drafts/use-expense-draft';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelField } from '@/shared/ui/pixel-field';
import { TaxonomyPicker } from '../taxonomy/taxonomy-picker';
import { useOnline } from '../personal-expenses/use-online';
import { equalAllocations, matchesEqualSplit, sumMinor } from './shared-money';
import { AmountBalanceStatus } from '../expense-form/amount-balance-status';
import type { EntryFormHandle } from '../expense-form/expense-entry-shell';
import type { SharedExpenseFill } from './shared-text-entry';
import { ExpenseMoreFields } from '../expense-form/expense-more-fields';
import { hasMoreValues, isChosenCategory } from '../expense-form/more-values';
import '../expense-form/expense-form.css';

function today(timezone: string) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)!.value).join('-');
}
function majorFromMinor(value: string, currency: string) {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
  const raw = value.padStart(digits + 1, '0');
  return digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw;
}
function valuesFrom(rows: SharedExpense['payers'] | SharedExpense['allocations'], currency: string) {
  return Object.fromEntries(rows.map(row => [row.user_id, majorFromMinor(row.amount_minor, currency)]));
}

export function SharedExpenseForm({ groupId, spaceId, spaceVersion, writable, currency, timezone, currentUserId, participants, terms, record, lockKind, onSaved, onReload, onCorrection, onDelete, hidden, notice, onRecovery, ref }: {
  groupId: string; spaceId: string; spaceVersion: number; writable: boolean; currency: string; timezone: string; currentUserId: string; participants: SharedParticipant[]; terms: TaxonomyTerm[];
  record?: SharedExpense; onSaved: (result: SharedExpenseMutation) => void; onReload?: () => Promise<SharedExpense | undefined>;
  lockKind?: 'PENDING' | 'PERMANENT';
  onCorrection?: (record: SharedExpense) => void;
  /** U8: editing shows "Delete" at the bottom left; it opens the delete confirmation. */
  onDelete?: () => void;
  /** From `SharedExpenseEntry`: kept mounted but hidden while the sentence is shown, so nothing typed is lost. */
  hidden?: boolean;
  /** Shown above the fields. */
  notice?: ReactNode;
  /** The saved draft the reader still has to review or discard, or null. */
  onRecovery?: (load: DraftLoadResult | null) => void;
  ref?: Ref<EntryFormHandle<SharedExpenseFill>>;
}) {
  const t = useTranslations();
  const [title, setTitle] = useState(record?.title ?? '');
  const [amount, setAmount] = useState(record ? majorFromMinor(record.amount_minor, currency) : '');
  const [date, setDate] = useState(record?.occurred_on ?? today(timezone));
  const [note, setNote] = useState(record?.note ?? '');
  const [category, setCategory] = useState(record?.category_id ?? '');
  const [tags, setTags] = useState(record?.tag_ids ?? []);
  const [payerIds, setPayerIds] = useState(record?.payers.map(row => row.user_id) ?? [currentUserId]);
  const [payerValues, setPayerValues] = useState(record ? valuesFrom(record.payers, currency) : {});
  // An edited expense whose shares are exactly the equal split (API remainder rule) reopens as "Split equally".
  const [allocationMode, setAllocationMode] = useState<'EQUAL' | 'FIXED'>(() => !record || matchesEqualSplit(record.amount_minor, record.allocations) ? 'EQUAL' : 'FIXED');
  const [allocationIds, setAllocationIds] = useState(record?.allocations.map(row => row.user_id) ?? participants.map(row => row.user_id));
  const [allocationValues, setAllocationValues] = useState(record ? valuesFrom(record.allocations, currency) : {});
  const [moreOpen, setMoreOpen] = useState(() => hasMoreValues(record));
  const [categoryName, setCategoryName] = useState('');
  const [version, setVersion] = useState(record?.version);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [locked, setLocked] = useState(false);
  const [dirty, setDirty] = useState(false);
  const online = useOnline();
  const context = useMemo(() => ({ actorUserId: currentUserId, groupId, spaceId, mode: 'SHARED_EXPENSES' as const,
    operation: record ? 'UPDATE' as const : 'CREATE' as const, resourceId: record?.id ?? null,
    spaceVersion, recordVersion: record?.version ?? null, writable }), [currentUserId, groupId, record, spaceId, spaceVersion, writable]);
  const draft = useExpenseDraft(context);
  const persistDraft = draft.persist;
  const recoveryPending = draft.load.state !== 'MISSING' && !draft.reviewed;
  const eligible = participants.filter(row => row.effective_to === null && row.effective_from <= date);
  const draftPayload = useMemo<SharedExpenseDraftPayload>(() => ({ title, amount, occurred_on: date, note, category_id: category,
    tag_ids: [...tags].sort(), payer_ids: [...payerIds].sort(), payer_values: payerValues, allocation_mode: allocationMode,
    allocation_ids: [...allocationIds].sort(), allocation_values: allocationValues,
  }), [allocationIds, allocationMode, allocationValues, amount, category, date, note, payerIds, payerValues, tags, title]);
  useEffect(() => { if (dirty) persistDraft(draftPayload); }, [dirty, persistDraft, draftPayload]);
  function change<T>(setter: (next: T) => void, value: T) { setDirty(true); setter(value); }
  function toggle(id: string, values: string[], setter: (next: string[]) => void) {
    change(setter, values.includes(id) ? values.filter(value => value !== id) : [...values, id]);
  }
  function reviewDraft() {
    const value = (draft.load.state === 'READY' || draft.load.state === 'STALE'
      ? draft.load.draft.payload : undefined) as SharedExpenseDraftPayload | undefined;
    if (!value) return;
    const validIds = new Set(participants.filter(person => person.effective_to === null
      && person.effective_from <= value.occurred_on).map(person => person.user_id));
    if ([...value.payer_ids, ...value.allocation_ids].some(id => !validIds.has(id))) {
      setError(t('shared.form.draftPermissions'));
      return;
    }
    draft.review(); setTitle(value.title); setAmount(value.amount); setDate(value.occurred_on); setNote(value.note);
    setCategory(value.category_id); setTags(value.tag_ids); setPayerIds(value.payer_ids); setPayerValues(value.payer_values);
    setAllocationMode(value.allocation_mode); setAllocationIds(value.allocation_ids); setAllocationValues(value.allocation_values); setDirty(true);
    if (hasMoreValues(value)) setMoreOpen(true);
  }
  useEffect(() => { onRecovery?.(recoveryPending ? draft.load : null); }, [draft.load, onRecovery, recoveryPending]);
  useImperativeHandle(ref, () => ({
    // Like typing: the values become the draft. One payer, split equally between the members of that day. Tags and a note stay.
    fill(values) {
      setTitle(values.title); setAmount(values.amount); setDate(values.occurred_on); setCategory(values.category_id);
      setPayerIds([values.payer_id]); setPayerValues({}); setAllocationMode('EQUAL'); setAllocationValues({});
      setAllocationIds(participants.filter(row => row.effective_to === null && row.effective_from <= values.occurred_on).map(row => row.user_id));
      setDirty(true); setError(''); setLocked(false);
      if (hasMoreValues(values)) setMoreOpen(true);
    },
    reviewDraft,
    discardDraft: draft.discard,
  }));
  const nameFor = (id: string) => participants.find(person => person.user_id === id)?.display_name ?? id;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!online || busy || conflict) return;
    setError(''); setLocked(false);
    try {
      const amount_minor = majorToMinorString(amount, currency);
      // A single payer has no amount field: they paid the total.
      const payers = [...payerIds].sort().map(user_id => ({ user_id, amount_minor: majorToMinorString(
        payerIds.length === 1 ? amount : payerValues[user_id] ?? '', currency) }));
      const allocations = allocationMode === 'EQUAL' ? equalAllocations(amount_minor, allocationIds)
        : [...allocationIds].sort().map(user_id => ({ user_id, amount_minor: majorToMinorString(allocationValues[user_id] ?? '', currency) }));
      if (!payers.length || !allocations.length || sumMinor(payers.map(row => row.amount_minor)) !== amount_minor || sumMinor(allocations.map(row => row.amount_minor)) !== amount_minor) {
        throw new Error('SHARED_TOTAL_MISMATCH');
      }
      const payload = { amount_minor, occurred_on: date, title: title.trim(), note: note.trim() || null,
        ...(category ? { category_id: category } : {}), tag_ids: [...tags].sort(), payers, allocations, ...(record ? { version } : {}) };
      const savedDraft = draft.persist(draftPayload);
      if (!savedDraft) { setError(t('shared.form.draftStoragePending')); return; }
      setBusy(true);
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${spaceId}/shared-expenses${record ? `/${record.id}` : ''}`, {
        method: record ? 'PATCH' : 'POST', body: JSON.stringify({ ...payload, request_id: savedDraft.request_id }),
      });
      const result = sharedExpenseMutationSchema.parse(response.data); draft.discard(); onSaved(result);
    } catch (failure) {
      if (failure instanceof AppClientError && failure.status === 409) {
        if (['SHARED_PERIOD_TEMPORARY_LOCK', 'SHARED_PERIOD_PERMANENT_LOCK', 'SHARED_PERIOD_LOCKED'].includes(failure.code)) {
          const resolvedLock = failure.code === 'SHARED_PERIOD_TEMPORARY_LOCK' ? 'PENDING'
            : failure.code === 'SHARED_PERIOD_PERMANENT_LOCK' ? 'PERMANENT' : lockKind;
          setLocked(resolvedLock === 'PERMANENT'); setError(resolvedLock === 'PENDING'
            ? t('shared.form.pendingLock')
            : t('shared.form.permanentLock'));
        } else {
          setConflict(true); setError(t('shared.form.versionChanged'));
        }
      } else if (failure instanceof Error && failure.message === 'SHARED_TOTAL_MISMATCH') {
        setError(t('shared.form.unbalanced'));
      } else if (failure instanceof AppClientError && [403, 404].includes(failure.status)) {
        setError(t('shared.form.permissionChanged'));
      } else if (failure instanceof AppClientError && failure.status === 400) {
        setError(t('shared.form.draftRejected'));
      } else setError(t('shared.form.unconfirmed'));
    } finally { setBusy(false); }
  }
  async function refreshVersion() {
    if (!onReload) return;
    setBusy(true);
    try { const latest = await onReload(); setVersion(latest?.version); setConflict(false); setError(''); }
    catch { setError(t('shared.form.reloadFailed')); }
    finally { setBusy(false); }
  }
  const disabled = busy || recoveryPending;
  const submitButton = <PixelButton emphasis="primary" type="submit" disabled={!online || busy || conflict || !writable || recoveryPending}>{busy ? t('common.confirming') : draft.reviewed ? t('drafts.resend') : record ? t('common.saveChanges') : t('common.saveExpense')}</PixelButton>;
  return <form onSubmit={submit} className="shared-form expense-form" hidden={hidden}>
    <div className="expense-form__fields">
    {notice}
    <DraftRecovery load={draft.load} reviewed={draft.reviewed} onReview={reviewDraft} onDiscard={draft.discard} />
    <PixelField label={t('shared.form.title')} value={title} onChange={event => change(setTitle, event.target.value)} required maxLength={200} disabled={disabled} />
    <PixelField label={t('shared.form.total', { currency })} inputMode="decimal" value={amount} onChange={event => change(setAmount, event.target.value)} required disabled={disabled} />
    <PixelField label={t('shared.form.date')} type="date" value={date} max={today(timezone)} onChange={event => change(setDate, event.target.value)} required disabled={disabled} />
    <fieldset><legend>{t('shared.form.payers')}</legend>{eligible.map(person => <div className="shared-amount-row" key={person.user_id}>
      <label><input disabled={disabled} type="checkbox" aria-label={t('shared.form.payerName', { name: person.display_name })} checked={payerIds.includes(person.user_id)} onChange={() => toggle(person.user_id, payerIds, setPayerIds)} />{person.display_name}</label>
      {payerIds.length > 1 && payerIds.includes(person.user_id) && <PixelField label={t('shared.form.payerAmount', { name: person.display_name })} inputMode="decimal" value={payerValues[person.user_id] ?? ''}
        disabled={disabled} onChange={event => change(setPayerValues, { ...payerValues, [person.user_id]: event.target.value })} />}
    </div>)}
      {payerIds.length > 1 && <AmountBalanceStatus total={amount} values={payerValues} ids={payerIds} currency={currency} nameFor={nameFor} disabled={disabled}
        onFill={(id, value) => change(setPayerValues, { ...payerValues, [id]: value })} />}
    </fieldset>
    <fieldset><legend>{t('shared.form.split')}</legend><label className="pixel-field">{t('shared.form.splitMethod')}<select disabled={disabled} aria-label={t('shared.form.splitMethod')} className="pixel-field__input" value={allocationMode} onChange={event => change(setAllocationMode, event.target.value as 'EQUAL' | 'FIXED')}>
      <option value="EQUAL">{t('shared.form.equal')}</option><option value="FIXED">{t('shared.form.fixed')}</option></select></label>
      {eligible.map(person => <div className="shared-amount-row" key={person.user_id}>
        <label><input disabled={disabled} type="checkbox" aria-label={t('shared.form.shareName', { name: person.display_name })} checked={allocationIds.includes(person.user_id)} onChange={() => toggle(person.user_id, allocationIds, setAllocationIds)} />{person.display_name}</label>
        {allocationMode === 'FIXED' && allocationIds.includes(person.user_id) && <PixelField label={t('shared.form.shareAmount', { name: person.display_name })} inputMode="decimal" value={allocationValues[person.user_id] ?? ''}
          disabled={disabled} onChange={event => change(setAllocationValues, { ...allocationValues, [person.user_id]: event.target.value })} />}
      </div>)}
      {allocationMode === 'FIXED' && allocationIds.length > 0 && <AmountBalanceStatus total={amount} values={allocationValues} ids={allocationIds} currency={currency} nameFor={nameFor} disabled={disabled}
        onFill={(id, value) => change(setAllocationValues, { ...allocationValues, [id]: value })} />}
    </fieldset>
    <ExpenseMoreFields open={moreOpen} onOpenChange={setMoreOpen} categoryName={isChosenCategory(category) ? categoryName : undefined} tagCount={tags.length} hasNote={Boolean(note.trim())}>
      <TaxonomyPicker spaceId={spaceId} categoryId={category} tagIds={tags} historicalTerms={terms} onCategoryNameChange={setCategoryName} onChange={(id, ids) => { setDirty(true); setCategory(id); setTags(ids); }} disabled={disabled} />
      <PixelField label={t('shared.form.note')} value={note} onChange={event => change(setNote, event.target.value)} maxLength={2000} disabled={disabled} />
    </ExpenseMoreFields>
    {!online && <p className="ledger-with-icon" role="status"><LedgerIcon name="status-offline" size={32} />{t('shared.form.offline')}</p>}
    </div>
    {draft.storageError && <p role="alert">{t('shared.form.storageError')}</p>}
    {error && <p role="alert" className={locked ? "ledger-with-icon" : undefined}>{locked && <LedgerIcon name="status-lock" size={32} />}{error}</p>}
    {conflict && onReload && <PixelButton type="button" emphasis="secondary" onClick={() => void refreshVersion()} disabled={busy || !online}>{t('common.loadLatest')}</PixelButton>}
    {locked && lockKind !== 'PENDING' && record && onCorrection && <PixelButton type="button" emphasis="secondary" onClick={() => onCorrection(record)}>{t('shared.createCorrection')}</PixelButton>}
    {record && onDelete ? <div className="expense-form__actions">
      <PixelButton type="button" emphasis="danger" className="expense-form__delete" disabled={busy || !writable} onClick={onDelete}>{t('common.delete')}</PixelButton>
      {submitButton}
    </div> : submitButton}
  </form>;
}
