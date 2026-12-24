"use client";
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { appFetch, AppClientError } from '@/shared/api/app-fetch';
import { importListSchema, importUndoSchema, type ImportBatch } from '@/shared/api/personal-import-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { useFormatInstant } from '@/shared/i18n/use-browser-clock';
import { PixelButton } from '@/shared/ui/pixel-button';

/**
 * Import P1 (spec §3.5, §9): imports of the last 30 days. "Undo" asks twice; the second press deletes every
 * record of the batch that is still active, records edited since included.
 */
export function useImportUndo(spaceId: string, onUndone: (batch: ImportBatch, deleted: number) => void) {
  const [arming, setArming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; code: string } | null>(null);
  const requests = useRef(new Map<string, string>());
  const press = async (batch: ImportBatch) => {
    if (busy) return;
    if (arming !== batch.id) { setArming(batch.id); setError(null); return; }
    if (!requests.current.has(batch.id)) requests.current.set(batch.id, crypto.randomUUID());
    setBusy(batch.id); setError(null);
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${spaceId}/personal-imports/${batch.id}/undo`, {
        method: 'POST', body: JSON.stringify({ request_id: requests.current.get(batch.id) }),
      });
      const result = importUndoSchema.parse(response.data);
      setArming(null);
      onUndone(result.batch, result.deleted_count);
    } catch (caught) {
      setError({ id: batch.id, code: caught instanceof AppClientError ? caught.code : 'UNCONFIRMED' });
    } finally { setBusy(null); }
  };
  return { arming, busy, error, press, disarm: () => setArming(null) };
}

export function undoErrorKey(code: string) {
  return code === 'IMPORT_UNDO_EXPIRED' ? 'done.undoExpired' : code === 'SPACE_ARCHIVED' ? 'archived' : 'done.undoFailed';
}

export function ImportHistory({ spaceId, currency, writable, refreshKey, onUndone }: {
  spaceId: string; currency: string; writable: boolean; refreshKey: number; onUndone: (batch: ImportBatch, deleted: number) => void;
}) {
  const t = useTranslations('personalImport');
  const money = useFormatMoney();
  const formatInstant = useFormatInstant();
  const [batches, setBatches] = useState<ImportBatch[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Read at load time, so render stays pure; undo windows are days long.
  const [loadedAt, setLoadedAt] = useState(0);
  const fetchList = useCallback(() => appFetch<{ data: unknown }>(`/api/app/spaces/${spaceId}/personal-imports`, { method: 'GET' })
    .then(response => importListSchema.parse(response.data).batches), [spaceId]);
  const show = useCallback((result: ImportBatch[] | null) => {
    if (result) { setBatches(result); setLoadedAt(Date.now()); setFailed(false); } else setFailed(true);
  }, []);
  const load = useCallback(() => fetchList().then(show, () => show(null)), [fetchList, show]);
  useEffect(() => {
    let active = true;
    fetchList().then(list => { if (active) show(list); }, () => { if (active) show(null); });
    return () => { active = false; };
  }, [fetchList, show, refreshKey]);
  const undo = useImportUndo(spaceId, (batch, deleted) => {
    setBatches(list => list?.map(item => item.id === batch.id ? batch : item) ?? null);
    onUndone(batch, deleted);
  });
  return <section className="mimic-card import-history" aria-labelledby="import-history-title" id="import-history">
    <h2 id="import-history-title">{t('history.title')}</h2>
    <p className="import-muted">{t('history.intro')}</p>
    {failed ? <div role="alert"><p>{t('history.loadFailed')}</p>
      <PixelButton emphasis="secondary" type="button" onClick={() => { setFailed(false); setBatches(null); void load(); }}>{t('history.reload')}</PixelButton></div>
      : batches === null ? <p className="import-muted" aria-busy="true">{t('history.loading')}</p>
        : batches.length === 0 ? <p className="import-muted">{t('history.empty')}</p>
          : <ul className="import-history__list">{batches.map(batch => {
            const when = formatInstant(batch.created_at) ?? batch.created_at.slice(0, 10);
            const expired = Date.parse(batch.undo_until) < loadedAt;
            const armed = undo.arming === batch.id;
            return <li key={batch.id} className="import-history__item">
              <div className="import-history__text">
                <p><strong>{when}</strong> · <span className="import-history__source">{batch.source.name}</span></p>
                <p>{t('history.summary', { count: batch.row_count, total: money(batch.total_minor, currency) })}
                  {' '}{batch.undone_at ? <span className="import-badge" data-tone="muted">{t('history.undone')}</span>
                    : <span className="import-muted">{t('history.remaining', { count: batch.active_count })}</span>}</p>
                {armed && <p className="import-warning" id={`import-undo-${batch.id}`}>{t('done.undoWarning', { count: batch.active_count })}</p>}
                {undo.error?.id === batch.id && <p role="alert">{t(undoErrorKey(undo.error.code))}</p>}
              </div>
              {!batch.undone_at && !expired && batch.active_count > 0 && <PixelButton emphasis="danger" type="button"
                disabled={!writable || undo.busy !== null} aria-describedby={armed ? `import-undo-${batch.id}` : undefined}
                aria-label={armed ? undefined : t('history.undoLabel', { when, source: batch.source.name })}
                onClick={() => void undo.press(batch)}>{armed ? t('done.undoArm') : t('history.undo')}</PixelButton>}
            </li>;
          })}</ul>}
  </section>;
}
