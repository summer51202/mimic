"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { PixelButton } from "./pixel-button";
import styles from "./pixel-toast.module.css";

/** U5: how long a success or information toast stays on screen while nothing pauses it. */
export const TOAST_DURATION_MS = 4000;

type ToastMessage = { id: number; text: string };

/**
 * U5: success and information messages ("saved", "deleted", "list refreshed") as a toast above the
 * floating record button and the bottom navigation. Errors and conflicts stay where they are.
 * A new message replaces the current one; nothing stacks.
 */
export function useToast(): { toast: ReactNode; showToast: (text: string) => void; clearToast: () => void } {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const counter = useRef(0);
  const showToast = useCallback((text: string) => {
    if (!text) return;
    counter.current += 1;
    setMessage({ id: counter.current, text });
  }, []);
  const clearToast = useCallback(() => setMessage(null), []);
  return { toast: <PixelToast message={message} onDismiss={clearToast} />, showToast, clearToast };
}

export function PixelToast({ message, onDismiss }: { message: ToastMessage | null; onDismiss: () => void }) {
  const t = useTranslations("common");
  // Pause reasons belong to one message: a hidden toast may never see its pointer leave or its focus go.
  const [paused, setPaused] = useState({ id: 0, pointer: false, focus: false });
  const remaining = useRef(TOAST_DURATION_MS);
  const id = message?.id ?? 0;
  const isPaused = paused.id === id && (paused.pointer || paused.focus);
  const pause = (change: { pointer?: boolean; focus?: boolean }) =>
    setPaused((value) => ({ ...(value.id === id ? value : { pointer: false, focus: false }), ...change, id }));

  // Each new message gets the full time.
  useEffect(() => { remaining.current = TOAST_DURATION_MS; }, [message?.id]);

  useEffect(() => {
    if (!message || isPaused) return;
    const started = Date.now();
    const timer = window.setTimeout(onDismiss, remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [message, isPaused, onDismiss]);

  // The live region stays mounted so screen readers announce each new text.
  return <div className={styles.layer}>
    <div
      className={styles.toast}
      data-pixel-toast
      data-open={message ? "true" : "false"}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) pause({ focus: false }); }}
      onFocus={() => pause({ focus: true })}
      onPointerEnter={() => pause({ pointer: true })}
      onPointerLeave={() => pause({ pointer: false })}
    >
      <p aria-atomic="true" aria-live="polite" className={styles.text} role="status">{message?.text}</p>
      {message && <PixelButton className={styles.close} emphasis="secondary" iconOnlyLabel={t("dismissNotice")} onClick={onDismiss} type="button">
        <span aria-hidden="true">X</span>{/* // i18n-exempt: Decorative close glyph. */}
      </PixelButton>}
    </div>
  </div>;
}
