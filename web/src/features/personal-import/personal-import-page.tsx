"use client";
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appFetch, AppClientError } from '@/shared/api/app-fetch';
import { importCreateSchema, importPreviewSchema, importSuggestSchema, type ImportBatch } from '@/shared/api/personal-import-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { LedgerIcon } from '@/shared/ui/pixel-notebook';
import { PixelButton } from '@/shared/ui/pixel-button';
import { useToast } from '@/shared/ui/pixel-toast';
import { UNCATEGORIZED_CATEGORY_ID } from '../expense-form/more-values';
import { useOnline } from '../personal-expenses/use-online';
import { decodeCsv, detectHeaderRow, IMPORT_ENCODINGS, IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv, tableFrom, type ImportEncoding } from './csv-read';
import { applyPreview, buildCandidates, filterCandidates, hasError, markRejected, selectedTotal, sentCandidates, writeRows, type BuildResult, type ImportCandidate, type ImportFilter } from './import-candidates';
import { ImportHistory, undoErrorKey, useImportUndo } from './import-history';
import { guessMapping, templateKey, type ImportMapping } from './import-mapping';
import type { ImportPageData } from './import-queries';
import { ImportItem } from './import-review';
import { aiErrorKey, applySuggestions, loadNoticeSeen, loadText, saveNoticeSeen, saveText, suggestTargets, textCandidates, textName } from './import-text';
import { AiNotice, ImportTextStep } from './import-text-step';
import { requestTextRows } from './parse-text-request';
import { clearDraft, loadDraft, loadTemplate, saveDraft, saveTemplate, type ImportDraft } from './import-storage';

type Step = 'source' | 'mapping' | 'text' | 'review' | 'done';
const CSV_STEPS: Step[] = ['source', 'mapping', 'review', 'done'];
const TEXT_STEPS: Step[] = ['source', 'text', 'review', 'done'];
interface LoadedFile { name: string; bytes: ArrayBuffer; text: string; encoding: ImportEncoding; rows: string[][] }
interface Done { batch: ImportBatch; skipped: number; undone: boolean }

function chestToday(timezone: string) {
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)!.value).join('-');
  } catch { return new Date().toISOString().slice(0, 10); }
}

export function PersonalImportPage({ data }: { data: ImportPageData }) {
  const t = useTranslations('personalImport');
  const money = useFormatMoney();
  const online = useOnline();
  const { toast, showToast } = useToast();
  const locale = useLocale();
  const { space, categories, tags } = data;
  const writable = space.status === 'ACTIVE';
  const today = useMemo(() => chestToday(space.timezone), [space.timezone]);
  const [step, setStep] = useState<Step>(writable && data.ai.available && data.mode === 'text' ? 'text' : 'source');
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [needsEncoding, setNeedsEncoding] = useState<{ name: string; bytes: ArrayBuffer } | null>(null);
  const [encodingChoice, setEncodingChoice] = useState<ImportEncoding>('UTF-8');
  const [headerIndex, setHeaderIndex] = useState(0);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [remember, setRemember] = useState(true);
  const [templateName, setTemplateName] = useState('');
  const [templateApplied, setTemplateApplied] = useState<string | null>(null);
  const [stats, setStats] = useState<BuildResult['stats'] | null>(null);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [restored, setRestored] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  // Fix round 4: after a refused batch, bring the first refused row into view.
  const [reveal, setReveal] = useState<{ row: number } | null>(null);
  const [bulkCategory, setBulkCategory] = useState(UNCATEGORIZED_CATEGORY_ID);
  const [busy, setBusy] = useState<'preview' | 'import' | 'text' | 'ai' | null>(null);
  // Import P2: the sentence, today's AI count, and the names the AI was already asked about.
  const [text, setText] = useState('');
  const [textError, setTextError] = useState<string | null>(null);
  const [textAttempt, setTextAttempt] = useState<{ text: string; requestId: string } | null>(null);
  const [aiUsed, setAiUsed] = useState(data.ai.used);
  const [noticeSeen, setNoticeSeen] = useState(false);
  const [aiPrompted, setAiPrompted] = useState(false);
  const [aiAsked, setAiAsked] = useState<ReadonlySet<string>>(new Set());
  const [aiMessage, setAiMessage] = useState<{ tone: 'error' | 'status'; text: string } | null>(null);
  const [suggestAttempt, setSuggestAttempt] = useState<{ key: string; requestId: string } | null>(null);
  const [doneKind, setDoneKind] = useState<'CSV' | 'TEXT'>('CSV');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [discardArmed, setDiscardArmed] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const firstRender = useRef(true);

  // A review list left on this device comes back after a reload (spec §9).
  useEffect(() => {
    let active = true;
    const saved = writable ? loadDraft(space.id) : null;
    const savedText = writable ? loadText(space.id) : '';
    const seen = loadNoticeSeen();
    // Deferred so the first client render matches the server render.
    queueMicrotask(() => {
      if (!active) return;
      setNoticeSeen(seen);
      if (savedText) setText(current => current || savedText);
      // P2.1: a list handed over from the expense dialog is new, not one left from an earlier visit.
      if (saved) { const { fresh, ...list } = saved; setDraft(list); setRestored(!fresh); setStep('review'); }
    });
    return () => { active = false; };
  }, [space.id, writable]);
  useEffect(() => { if (draft && step === 'review') saveDraft(space.id, draft); }, [draft, space.id, step]);
  useEffect(() => {
    if (reveal) document.getElementById(`import-item-${reveal.row}`)?.scrollIntoView({ block: 'center' });
  }, [reveal]);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const table = useMemo(() => file ? tableFrom(file.rows, headerIndex) : null, [file, headerIndex]);
  const candidates = draft?.candidates ?? [];
  const setCandidates = (update: (list: ImportCandidate[]) => ImportCandidate[]) =>
    setDraft(current => current ? { ...current, candidates: update(current.candidates) } : current);

  async function readFile(picked: File) {
    setFileError(null); setNeedsEncoding(null);
    if (picked.size > IMPORT_MAX_BYTES) { setFileError(t('source.tooLarge')); return; }
    let bytes: ArrayBuffer;
    try { bytes = await picked.arrayBuffer(); } catch { setFileError(t('source.readFailed')); return; }
    openBytes(picked.name, bytes);
  }

  function openBytes(name: string, bytes: ArrayBuffer, forced?: ImportEncoding) {
    const decoded = decodeCsv(bytes, forced);
    if (!decoded.ok) { setNeedsEncoding({ name, bytes }); setFileError(t('source.unreadable')); return; }
    const rows = parseCsv(decoded.text);
    if (rows.length < 2) { setFileError(t('source.empty')); return; }
    const key = templateKey(rows[detectHeaderRow(rows)] ?? []);
    const template = loadTemplate(key);
    const header = template && template.headerIndex < rows.length ? template.headerIndex : detectHeaderRow(rows);
    const body = tableFrom(rows, header);
    if (body.rows.length > IMPORT_MAX_ROWS) { setFileError(t('source.tooManyRows', { count: body.rows.length })); return; }
    setFile({ name, bytes, text: decoded.text, encoding: decoded.encoding, rows });
    setHeaderIndex(header);
    setMapping(template?.mapping.title !== undefined && template.mapping.title < body.columns ? template.mapping
      : guessMapping(body.header, body.rows, today, space.currency));
    setTemplateName(template?.name ?? name.replace(/\.[^.]+$/, '').slice(0, 80));
    setTemplateApplied(template?.name ?? null);
    setStep('mapping');
  }

  function changeHeader(index: number) {
    if (!file) return;
    setHeaderIndex(index);
    const body = tableFrom(file.rows, index);
    setMapping(guessMapping(body.header, body.rows, today, space.currency));
  }

  const mappingProblem = mapping && (mapping.date < 0 || mapping.amount < 0 || mapping.title < 0 ? 'required'
    : new Set([mapping.date, mapping.amount, mapping.title]).size < 3 ? 'sameColumns' : null);

  async function toReview() {
    if (!file || !table || !mapping || mappingProblem) return;
    if (table.rows.length > IMPORT_MAX_ROWS) { setFileError(t('source.tooManyRows', { count: table.rows.length })); return; }
    if (remember && templateName.trim()) saveTemplate(templateKey(table.header), { name: templateName.trim().slice(0, 80), mapping, headerIndex, encoding: file.encoding });
    const built = buildCandidates(table.rows, mapping, { today, currency: space.currency, uncategorizedId: UNCATEGORIZED_CATEGORY_ID });
    setStats(built.stats);
    const next: ImportDraft = { version: 1, kind: 'CSV', fileName: file.name, encoding: file.encoding, candidates: built.candidates, filter: 'all', previewFailed: false, attempt: null };
    openReview(next);
    await classify(next.candidates);
  }

  function openReview(next: ImportDraft) {
    setDraft(next); setRestored(false); setReviewError(null); setOpen(null); setAiAsked(new Set()); setAiMessage(null); setStep('review');
  }

  function seeNotice() { setNoticeSeen(true); saveNoticeSeen(); }

  /** An AI failure as a message; the daily limit also updates the count on screen. */
  function aiFailure(caught: unknown) {
    const key = aiErrorKey(caught instanceof AppClientError ? caught.code : '');
    if (key === 'limit') setAiUsed(data.ai.limit);
    return key === 'archived' ? t('archived') : t(`ai.errors.${key}`);
  }

  async function parseText() {
    if (busy) return;
    // The same sentence keeps its request id, so a retry is not counted twice.
    const attempt = textAttempt?.text === text ? textAttempt : { text, requestId: crypto.randomUUID() };
    setTextAttempt(attempt); setBusy('text'); setTextError(null);
    try {
      const result = await requestTextRows(space.id, { request_id: attempt.requestId, text, locale });
      setAiUsed(result.usage.used);
      if (!result.rows.length) { setTextError(t('text.empty')); return; }
      saveText(space.id, ''); setStats(null); setFile(null);
      openReview({ version: 1, kind: 'TEXT', fileName: textName(text), encoding: 'UTF-8', candidates: textCandidates(result.rows, text),
        filter: 'all', previewFailed: false, attempt: null });
    } catch (caught) { setTextError(aiFailure(caught)); } finally { setBusy(null); }
  }

  async function suggestCategories(titles: string[]) {
    if (!noticeSeen) { setAiPrompted(true); return; }
    if (busy || !titles.length) return;
    const key = JSON.stringify(titles);
    const attempt = suggestAttempt?.key === key ? suggestAttempt : { key, requestId: crypto.randomUUID() };
    setSuggestAttempt(attempt); setBusy('ai'); setAiMessage(null);
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-imports/suggest-categories`, {
        method: 'POST', body: JSON.stringify({ request_id: attempt.requestId, titles, locale }) });
      const result = importSuggestSchema.parse(response.data);
      setAiUsed(result.usage.used);
      setAiAsked(current => new Set([...current, ...titles]));
      const { changed } = applySuggestions(candidates, result.suggestions, UNCATEGORIZED_CATEGORY_ID);
      setCandidates(list => applySuggestions(list, result.suggestions, UNCATEGORIZED_CATEGORY_ID).candidates);
      setAiMessage({ tone: 'status', text: changed ? t('ai.filled', { count: changed }) : t('ai.noneFilled') });
    } catch (caught) { setAiMessage({ tone: 'error', text: aiFailure(caught) }); } finally { setBusy(null); }
  }

  async function classify(list: ImportCandidate[]) {
    setBusy('preview');
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-imports/preview`, {
        method: 'POST', body: JSON.stringify({ rows: list.map(candidate => ({ row: candidate.row, title: candidate.title.slice(0, 1000),
          ...(candidate.occurred_on ? { occurred_on: candidate.occurred_on } : {}), ...(candidate.amount_minor ? { amount_minor: candidate.amount_minor } : {}) })) }),
      });
      const preview = importPreviewSchema.parse(response.data);
      setDraft(current => current ? { ...current, candidates: applyPreview(current.candidates, preview.rows), previewFailed: false } : current);
    } catch {
      setDraft(current => current ? { ...current, previewFailed: true,
        candidates: current.candidates.map(candidate => candidate.reason_key === 'PENDING' ? { ...candidate, reason_key: 'NONE' } : candidate) } : current);
    } finally { setBusy(null); }
  }

  async function submit() {
    if (!draft || busy) return;
    const rows = writeRows(draft.candidates);
    const sent = sentCandidates(draft.candidates);
    if (!rows.length) return;
    if (!online) { setReviewError(t('review.errors.offline')); return; }
    const fingerprint = JSON.stringify([draft.fileName, rows]);
    const attempt = draft.attempt?.fingerprint === fingerprint ? draft.attempt : { fingerprint, requestId: crypto.randomUUID() };
    setDraft({ ...draft, attempt }); saveDraft(space.id, { ...draft, attempt });
    setBusy('import'); setReviewError(null);
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${space.id}/personal-imports`, {
        method: 'POST', body: JSON.stringify({ request_id: attempt.requestId, source: { kind: draft.kind, name: draft.fileName.slice(0, 200) || draft.kind }, rows }),
      });
      const result = importCreateSchema.parse(response.data);
      clearDraft(space.id);
      setDone({ batch: result.batch, skipped: draft.candidates.length - rows.length, undone: false });
      setDoneKind(draft.kind); setText(''); setTextAttempt(null);
      setDraft(null); setFile(null); setHistoryKey(key => key + 1); setStep('done');
      // Spec §9: one toast; no record confirmation and no celebration for an import.
      showToast(t('done.toast', { count: result.batch.row_count }));
    } catch (caught) {
      const code = caught instanceof AppClientError ? caught.code : '';
      if (code === 'IDEMPOTENCY_KEY_REUSED') setDraft(current => current ? { ...current, attempt: null } : current);
      const refusedIndexes = code === 'IMPORT_ROWS_INVALID' && caught instanceof AppClientError ? caught.rows?.map(row => row.index) ?? [] : [];
      const marked = markRejected(draft.candidates, sent, refusedIndexes);
      if (marked.rows.length) {
        setDraft(current => current ? { ...current, candidates: markRejected(current.candidates, sent, refusedIndexes).candidates,
          filter: current.filter === 'uncategorized' ? 'attention' : current.filter } : current);
        setOpen(null); setReveal({ row: marked.rows[0] });
        setReviewError(t('review.errors.rowsCount', { count: marked.rows.length }));
        return;
      }
      setReviewError(code === 'IMPORT_ROWS_INVALID' ? t('review.errors.rows') : code === 'SPACE_ARCHIVED' ? t('archived') : t('review.errors.unconfirmed'));
    } finally { setBusy(null); }
  }

  function discard() {
    if (!discardArmed) { setDiscardArmed(true); return; }
    clearDraft(space.id); setDraft(null); setDiscardArmed(false); setRestored(false); setStep(file && draft?.kind !== 'TEXT' ? 'mapping' : 'source');
  }

  const undo = useImportUndo(space.id, (batch, deleted) => {
    setDone(current => current ? { ...current, batch, undone: true } : current);
    setHistoryKey(key => key + 1);
    showToast(t('done.undoneToast', { count: deleted }));
  });

  const filter: ImportFilter = draft?.filter ?? 'all';
  const visible = filterCandidates(candidates, filter, UNCATEGORIZED_CATEGORY_ID);
  const selected = candidates.filter(candidate => candidate.checked && !hasError(candidate));
  const uncategorizedSelected = selected.filter(candidate => candidate.category_id === UNCATEGORIZED_CATEGORY_ID).length;
  const counts = { all: candidates.length, attention: filterCandidates(candidates, 'attention', UNCATEGORIZED_CATEGORY_ID).length,
    uncategorized: filterCandidates(candidates, 'uncategorized', UNCATEGORIZED_CATEGORY_ID).length };
  const ai = suggestTargets(candidates, UNCATEGORIZED_CATEGORY_ID, aiAsked);
  const aiRemaining = Math.max(0, data.ai.limit - aiUsed);
  const steps = step === 'text' || (step === 'review' && draft?.kind === 'TEXT') || (step === 'done' && doneKind === 'TEXT') ? TEXT_STEPS : CSV_STEPS;
  const columnName = (index: number) => table?.header[index]?.trim() || t('mapping.column', { number: index + 1 });
  const role = (index: number) => !mapping ? 'skip' : index === mapping.date ? 'date' : index === mapping.amount ? 'amount'
    : index === mapping.title ? 'title' : index === mapping.income ? 'income' : 'skip';
  const backHref = `/app/personal?space=${space.id}`;

  return <div className="personal-import" data-step={step}>
    <header className="personal-import__heading">
      <p className="personal-eyebrow ledger-with-icon"><LedgerIcon name="mode-personal" />{t('chestLine', { chest: space.name, currency: space.currency })}</p>
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <p className="personal-import__links"><Link className="mimic-text-button" href={backHref}>{t('back')}</Link>
        {step === 'source' && writable && <a className="mimic-text-button" href="#import-history">{t('history.title')}</a>}</p>
    </header>
    <ol className="import-steps" aria-label={t('steps.label')}>
      {steps.map((item, index) => <li key={item} data-state={item === step ? 'current' : steps.indexOf(step) > index ? 'done' : 'next'}
        aria-current={item === step ? 'step' : undefined}>{t('steps.item', { number: index + 1, name: t(`steps.${item}`) })}</li>)}
    </ol>
    {!writable && <p role="alert" className="mimic-card import-panel">{t('archived')}</p>}

    {step === 'source' && writable && <section className="mimic-card import-panel" aria-labelledby="import-step-title">
      <h2 id="import-step-title" ref={heading} tabIndex={-1}>{t('steps.source')}</h2>
      <div className="import-choices">
        <div className="mimic-card__sub import-card">
          <h3>{t('source.csvTitle')}</h3>
          <p className="import-muted">{t('source.csvIntro')}</p>
          <div className="import-drop" onDragOver={event => { event.preventDefault(); event.currentTarget.dataset.over = 'true'; }}
            onDragLeave={event => { delete event.currentTarget.dataset.over; }}
            onDrop={event => { event.preventDefault(); delete event.currentTarget.dataset.over; const picked = event.dataTransfer.files[0]; if (picked) void readFile(picked); }}>
            <span>{t('source.drop')}</span>
            <PixelButton emphasis="secondary" type="button" onClick={() => fileInput.current?.click()}>{t('source.choose')}</PixelButton>
            <input ref={fileInput} className="import-file-input" type="file" accept=".csv,.txt,text/csv,text/plain" tabIndex={-1} aria-hidden="true"
              data-testid="import-file" onChange={event => { const picked = event.target.files?.[0]; event.target.value = ''; if (picked) void readFile(picked); }} />
          </div>
          <p className="import-muted import-small">{t('source.limits')}</p>
          {fileError && <p role="alert">{fileError}</p>}
          {needsEncoding && <div className="import-encoding">
            <label className="pixel-field">{t('source.encoding')}
              <select className="pixel-field__input" value={encodingChoice} onChange={event => setEncodingChoice(event.target.value as ImportEncoding)}>
                {IMPORT_ENCODINGS.map(encoding => <option key={encoding} value={encoding}>{encoding}</option>)}
              </select></label>
            <PixelButton emphasis="secondary" type="button" onClick={() => openBytes(needsEncoding.name, needsEncoding.bytes, encodingChoice)}>{t('source.retryEncoding')}</PixelButton>
          </div>}
        </div>
        {data.ai.available ? <div className="mimic-card__sub import-card">
          <h3>{t('source.textTitle')}</h3>
          <p className="import-muted">{t('text.intro')}</p>
          <PixelButton emphasis="secondary" type="button" className="import-card__action" onClick={() => setStep('text')}>{t('text.start')}</PixelButton>
        </div> : <div className="mimic-card__sub import-card" data-disabled="true">
          <h3>{t('source.textTitle')} <span className="import-badge" data-tone="muted">{t('source.soon')}</span></h3>
          <p className="import-muted">{t('source.textIntro')}</p>
        </div>}
      </div>
    </section>}

    {step === 'text' && <ImportTextStep heading={heading} text={text} busy={busy === 'text'} remaining={aiRemaining} seen={noticeSeen} onSeen={seeNotice}
      online={online} error={textError} onText={value => { setText(value); saveText(space.id, value); setTextError(null); }}
      onBack={() => setStep('source')} onSubmit={() => void parseText()} />}

    {step === 'mapping' && file && table && mapping && <section className="mimic-card import-panel" aria-labelledby="import-step-title">
      <p className="personal-eyebrow">{t('steps.mapping')}</p>
      <h2 id="import-step-title" ref={heading} tabIndex={-1} className="import-file-name">{file.name}</h2>
      <ul className="import-detect" aria-label={t('mapping.detected')}>
        <li className="import-badge" data-tone="ok">{t('mapping.encoding', { encoding: file.encoding })}</li>
        <li className="import-badge" data-tone="ok">{t('mapping.size', { rows: table.rows.length, columns: table.columns })}</li>
        {(() => { const sample = buildCandidates(table.rows.slice(0, 200), mapping, { today, currency: space.currency, uncategorizedId: UNCATEGORIZED_CATEGORY_ID }).stats;
          return <>
            <li className="import-badge" data-tone={sample.roc ? 'warning' : 'ok'}>{sample.roc ? t('mapping.roc') : t('mapping.western')}</li>
            {sample.yearGuessed && <li className="import-badge" data-tone="warning">{t('mapping.yearGuessed')}</li>}
            {sample.negativeMeansExpense ? <li className="import-badge" data-tone="warning">{t('mapping.negativeExpense')}</li>
              : sample.negative && <li className="import-badge" data-tone="warning">{t('mapping.negative')}</li>}
            {mapping.currency >= 0 && <li className="import-badge" data-tone="warning">{t('mapping.currencyColumn', { currency: space.currency })}</li>}
          </>; })()}
      </ul>
      {templateApplied && <p className="import-note">{t('mapping.templateApplied', { name: templateApplied })}</p>}
      <div className="import-map-grid">
        {(['date', 'amount', 'title', 'income'] as const).map(key => <label className="pixel-field" key={key}>{t(`mapping.fields.${key}`)}
          <select className="pixel-field__input" value={mapping[key]} onChange={event => setMapping({ ...mapping, [key]: Number(event.target.value) })}>
            <option value={-1}>{t('mapping.none')}</option>
            {table.header.map((_, index) => <option key={index} value={index}>{columnName(index)}</option>)}
          </select></label>)}
        <label className="pixel-field">{t('mapping.headerRow')}
          <select className="pixel-field__input" value={headerIndex} onChange={event => changeHeader(Number(event.target.value))}>
            {file.rows.slice(0, Math.min(file.rows.length - 1, 30)).map((row, index) => <option key={index} value={index}>
              {t('mapping.headerRowOption', { number: index + 1, text: row.filter(Boolean).join(' / ').slice(0, 40) })}</option>)}
          </select></label>
      </div>
      {mappingProblem && <p role="alert">{t(`mapping.${mappingProblem}`)}</p>}
      <div className="import-table-scroll" role="region" aria-label={t('mapping.preview')} tabIndex={0}>
        <table className="import-table">
          <caption>{t('mapping.preview')}</caption>
          <thead><tr>{table.header.map((_, index) => <th key={index} scope="col">{columnName(index)}
            <span className="import-badge" data-tone={role(index) === 'skip' ? 'muted' : 'ok'}>{t(`mapping.role.${role(index)}`)}</span></th>)}</tr></thead>
          <tbody>{table.rows.slice(0, 4).map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="import-note">{t('mapping.note')}</p>
      <div className="import-template">
        <label className="import-check"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />{t('mapping.remember')}</label>
        <label className="pixel-field">{t('mapping.templateName')}
          <input className="pixel-field__input" type="text" maxLength={80} value={templateName} disabled={!remember} onChange={event => setTemplateName(event.target.value)} /></label>
      </div>
      {fileError && <p role="alert">{fileError}</p>}
      <div className="import-actions">
        <PixelButton emphasis="secondary" type="button" onClick={() => setStep('source')}>{t('previous')}</PixelButton>
        <PixelButton emphasis="primary" type="button" disabled={!!mappingProblem} onClick={() => void toReview()}>{t('mapping.next')}</PixelButton>
      </div>
    </section>}

    {step === 'review' && draft && <form className="mimic-card import-panel import-review" aria-labelledby="import-step-title" data-dirty="true"
      onSubmit={event => event.preventDefault()}>
      <p className="personal-eyebrow">{t('steps.review')}</p>
      <h2 id="import-step-title" ref={heading} tabIndex={-1}>{t('review.title')}</h2>
      <p className="import-muted">{t('review.intro', { file: draft.fileName })}</p>
      {restored && <p className="import-note" role="status">{t('review.restored')}</p>}
      {stats?.negativeMeansExpense && <p className="import-note">{t('mapping.negativeExpense')}</p>}
      {busy === 'preview' && <p className="import-note" role="status">{t('review.classifying')}</p>}
      {draft.previewFailed && <div className="import-note" role="alert"><p>{t('review.previewFailed')}</p>
        <PixelButton emphasis="secondary" type="button" disabled={busy !== null} onClick={() => void classify(draft.candidates)}>{t('review.retryPreview')}</PixelButton></div>}
      <div className="import-toolbar">
        <div className="import-filters" role="group" aria-label={t('review.filterLabel')}>
          {(['all', 'attention', 'uncategorized'] as const).map(key => <button key={key} type="button" className="pixel-choice" aria-pressed={filter === key}
            onClick={() => setDraft({ ...draft, filter: key })}>{t(`review.filters.${key}`, { count: counts[key] })}</button>)}
        </div>
        <div className="import-bulk">
          <label className="pixel-field">{t('review.bulkLabel')}
            <select className="pixel-field__input" value={bulkCategory} onChange={event => setBulkCategory(event.target.value)}>
              {categories.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
            </select></label>
          <PixelButton emphasis="secondary" type="button" disabled={!selected.length || busy !== null} onClick={() => {
            setCandidates(list => list.map(candidate => candidate.checked && !hasError(candidate) && candidate.category_id !== bulkCategory
              ? { ...candidate, category_id: bulkCategory, source: 'USER', reason_key: 'USER', reason_params: {} } : candidate));
            showToast(t('review.bulkDone', { count: selected.length, category: categories.find(term => term.id === bulkCategory)?.name ?? '' }));
          }}>{t('review.bulkApply')}</PixelButton>
        </div>
      </div>
      {data.ai.available && (ai.rows > 0 || aiMessage) && <div className="import-ai">
        {ai.rows > 0 && <PixelButton id="import-ai-button" emphasis="secondary" type="button" disabled={busy !== null || !online || aiRemaining <= 0}
          aria-describedby="import-ai-notice" onClick={() => void suggestCategories(ai.titles)}>
          {busy === 'ai' ? t('ai.suggesting') : t('ai.suggest', { count: ai.rows })}</PixelButton>}
        {ai.rows > 0 && <AiNotice id="import-ai-notice" seen={noticeSeen || !aiPrompted} onSeen={() => { seeNotice(); document.getElementById('import-ai-button')?.focus(); }} />}
        {ai.rows > 0 && <p className="import-muted import-small">{t('ai.remaining', { count: aiRemaining })}</p>}
        {busy === 'ai' && <p className="import-visually-hidden" role="status">{t('ai.suggesting')}</p>}
        {aiMessage ? <p role={aiMessage.tone === 'error' ? 'alert' : 'status'}>{aiMessage.text}</p>
          : aiRemaining <= 0 && <p role="status">{t('ai.errors.limit')}</p>}
      </div>}
      {visible.length === 0 ? <p className="import-muted">{t('review.emptyFilter')}</p>
        : <ul className="import-items">{visible.map(candidate => <ImportItem key={candidate.row} candidate={candidate} open={open === candidate.row}
          onToggleOpen={() => setOpen(open === candidate.row ? null : candidate.row)} categories={categories} tags={tags} currency={space.currency}
          today={today} disabled={busy === 'import'} onChange={next => setCandidates(list => list.map(item => item.row === next.row ? next : item))} />)}</ul>}
      <div className="import-discard">
        <PixelButton emphasis="danger" type="button" disabled={busy !== null} onClick={discard} onBlur={() => setDiscardArmed(false)}>
          {discardArmed ? t('review.discardArm') : t('review.discard')}</PixelButton>
        {discardArmed && <p className="import-warning">{t('review.discardWarning')}</p>}
      </div>
      <div className="import-bar" role="region" aria-label={t('review.barLabel')}>
        <p className="import-bar__summary" aria-live="polite">{t.rich('review.selected', {
          count: () => <strong>{selected.length}</strong>, total: () => <strong>{money(selectedTotal(selected), space.currency)}</strong> })}
          {uncategorizedSelected > 0 && <span className="import-bar__warn">{t('review.uncategorizedSelected', { count: uncategorizedSelected })}</span>}</p>
        {reviewError && <p className="import-bar__error" role="alert">{reviewError}</p>}
        <div className="import-bar__actions">
          {(draft.kind === 'TEXT' ? text !== '' : file) && <PixelButton emphasis="secondary" type="button" className="import-bar__back" disabled={busy !== null}
            onClick={() => setStep(draft.kind === 'TEXT' ? 'text' : 'mapping')}>{t('previous')}</PixelButton>}
          <PixelButton emphasis="primary" type="button" disabled={!selected.length || busy !== null || !online} aria-describedby={busy === 'import' ? 'import-progress' : undefined}
            onClick={() => void submit()}>{busy === 'import' ? t('review.importing', { count: selected.length }) : t('review.import')}</PixelButton>
        </div>
        {busy === 'import' && <p id="import-progress" className="import-visually-hidden" role="status">{t('review.importing', { count: selected.length })}</p>}
      </div>
    </form>}

    {step === 'done' && done && <section className="mimic-card import-panel" aria-labelledby="import-step-title">
      <p className="personal-eyebrow">{t('steps.done')}</p>
      <h2 id="import-step-title" ref={heading} tabIndex={-1}>{t('done.title', { count: done.batch.row_count })}</h2>
      <p className="import-muted">{t('done.meta', { total: money(done.batch.total_minor, space.currency), source: done.batch.source.name, skipped: done.skipped })}</p>
      <div className="import-actions">
        <PixelButton emphasis="primary" type="button" onClick={() => { setDone(null); setStep('source'); }}>{t('done.again')}</PixelButton>
        <PixelButton emphasis="danger" type="button" disabled={done.undone || undo.busy !== null}
          aria-describedby={undo.arming === done.batch.id ? 'import-undo-now' : undefined}
          onClick={() => void undo.press(done.batch)}>{done.undone ? t('done.undone') : undo.arming === done.batch.id ? t('done.undoArm') : t('done.undo')}</PixelButton>
        <Link className="pixel-button" data-emphasis="secondary" href={backHref}>{t('done.viewMonth')}</Link>
      </div>
      {undo.arming === done.batch.id && !done.undone && <p className="import-warning" id="import-undo-now">{t('done.undoWarning', { count: done.batch.row_count })}</p>}
      {undo.error && <p role="alert">{t(undoErrorKey(undo.error.code))}</p>}
    </section>}

    {(step === 'source' || step === 'done') && <ImportHistory spaceId={space.id} currency={space.currency} writable={writable} refreshKey={historyKey}
      onUndone={(batch, deleted) => {
        if (done?.batch.id === batch.id) setDone({ ...done, batch, undone: true });
        showToast(t('done.undoneToast', { count: deleted }));
      }} />}
    {toast}
  </div>;
}
