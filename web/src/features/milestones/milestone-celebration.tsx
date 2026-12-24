"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type CSSProperties, type KeyboardEvent, type MouseEvent, useEffect, useId, useRef, useState } from "react";

import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import { appFetch } from "@/shared/api/app-fetch";
import { pendingMilestonesSchema, type MilestoneItem } from "@/shared/api/milestone-contracts";
import { drawFrame, loadSheet, playSceneFrames } from "@/shared/scene/sprite";
import { PixelButton } from "@/shared/ui/pixel-button";

import { milestoneKindView } from "./milestone-kinds";
import { celebrationDeferred, homePrimaryEndEvent, milestoneCheckEvent, setCelebrationActive } from "./milestone-signal";
import styles from "./milestone-celebration.module.css";

type Shown = { items: MilestoneItem[]; total: number };
type Variant = "desktop" | "phone";

const pendingPath = "/api/app/me/milestones/pending";
const celebratedPath = "/api/app/me/milestones/celebrated";
const seenKey = "mimic.milestones.celebrated-this-visit";
/** The desktop strip is used where the app shows its desktop layout (48rem, as the dialogs). */
const desktopMedia = "(min-width: 48rem)";
const celebration = timing.variants;
/** Home's ledger lasts 500 ms; never wait longer than this for it. */
const ledgerWaitMs = 2000;

function readSeen(): Set<string> {
  try {
    const raw = sessionStorage.getItem(seenKey);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSeen(seen: Set<string>) {
  try {
    sessionStorage.setItem(seenKey, JSON.stringify([...seen].slice(-200)));
  } catch {
    // Kept in memory for this visit.
  }
}

const focusable = 'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Owns the celebration state outside React: reads `pending` at most once at a time (a request during a
 * read runs once more afterwards), remembers what was closed during this visit, and posts `celebrated`.
 */
export function createCelebrationStore() {
  let inFlight = false;
  let again = false;
  let seen: Set<string> | null = null;
  let current: Shown | null = null;
  let listener: ((value: Shown | null) => void) | null = null;

  function set(value: Shown | null) {
    current = value;
    listener?.(value);
  }

  async function check(): Promise<void> {
    if (current) return;
    // V7: the class picker is (or was, on this page) shown; wait for the next page change.
    if (celebrationDeferred()) return;
    if (inFlight) {
      again = true;
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    inFlight = true;
    try {
      const response = await fetch(pendingPath, { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } });
      if (!response.ok) {
        // Release the unread body, or the request stays open (an older API answers 404 here).
        void response.body?.cancel().catch(() => undefined);
        return;
      }
      const parsed = pendingMilestonesSchema.safeParse(((await response.json()) as { data?: unknown } | null)?.data);
      if (!parsed.success) return;
      seen ??= readSeen();
      const fresh = parsed.data.items.filter((item) => !seen!.has(item.id));
      if (!fresh.length || navigator.onLine === false || current) return;
      // One screen at a time: another modal (for example the class picker) goes first.
      if (document.querySelector("dialog[open]") || celebrationDeferred()) return;
      set({ items: fresh, total: parsed.data.total - (parsed.data.items.length - fresh.length) });
    } catch {
      // Silent by design (spec §4.3).
    } finally {
      inFlight = false;
      if (again) {
        again = false;
        void check();
      }
    }
  }

  function close() {
    if (!current) return;
    const ids = current.items.map((item) => item.id);
    seen ??= readSeen();
    for (const id of ids) seen.add(id);
    writeSeen(seen);
    set(null);
    // Even when this fails the overlay does not return during this visit.
    void appFetch(celebratedPath, { method: "POST", body: JSON.stringify({ ids }) }).catch(() => undefined);
  }

  function subscribe(next: (value: Shown | null) => void) {
    listener = next;
    next(current);
    return () => { if (listener === next) listener = null; };
  }

  return { check, close, subscribe };
}

/**
 * Phase milestones §5.1: the full-screen celebration. Mounted once by the app shell. It reads `pending`
 * after every route change and on `requestMilestoneCheck()`, shows the oldest milestone only, and marks
 * everything it fetched as celebrated when closed. Missing API (404), errors and offline stay silent.
 */
export function MilestoneCelebration() {
  const t = useTranslations("celebration");
  const pathname = usePathname();
  const [store] = useState(createCelebrationStore);
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => store.subscribe(setShown), [store]);

  useEffect(() => {
    const timer = setTimeout(() => void store.check(), 0);
    return () => clearTimeout(timer);
  }, [store, pathname]);

  useEffect(() => {
    const listener = () => void store.check();
    window.addEventListener(milestoneCheckEvent, listener);
    return () => window.removeEventListener(milestoneCheckEvent, listener);
  }, [store]);

  if (!shown) return null;
  return <CelebrationDialog item={shown.items[0]} more={shown.total - 1} onClose={store.close} t={t} />;
}

function CelebrationDialog({ item, more, onClose, t }: {
  item: MilestoneItem;
  more: number;
  onClose: () => void;
  t: ReturnType<typeof useTranslations<"celebration">>;
}) {
  const id = useId();
  const titleId = `${id}-title`;
  const bodyId = `${id}-body`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [variant] = useState<Variant>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(desktopMedia).matches ? "desktop" : "phone");
  const view = milestoneKindView[item.kind];
  const motion = celebration[variant].celebration;

  // Modal lifecycle: open, remember and restore focus, and keep Home's primary animations out of the way.
  useEffect(() => {
    const dialog = dialogRef.current!;
    const restore = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    dialog.querySelector<HTMLElement>("[data-celebration-primary]")?.focus();
    setCelebrationActive(true);
    return () => {
      setCelebrationActive(false);
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      else dialog.removeAttribute("open");
      if (restore?.isConnected) restore.focus();
    };
  }, []);

  // Mimiku adventure-complete: once per visit, after Home's ledger (primary exclusion); reduced motion and
  // hidden pages show the last frame (spec §5.1).
  useEffect(() => {
    const sheet = sheetRef.current!;
    const last = motion.frames - 1;
    let stop: (() => void) | undefined;
    let cancelLoad: (() => void) | undefined;
    let waitTimer: ReturnType<typeof setTimeout> | undefined;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function play() {
      window.removeEventListener(homePrimaryEndEvent, play);
      clearTimeout(waitTimer);
      cancelLoad = loadSheet(sheet, `/pixel-ui/v1/${motion.asset_id}`, () => {
        if (reduced || document.hidden) {
          drawFrame(sheet, last);
          return;
        }
        stop = playSceneFrames(motion.frame_ms, (frame) => drawFrame(sheet, frame), () => drawFrame(sheet, last));
      });
    }

    if (document.querySelector("[data-home-scene][data-ledger]")) {
      window.addEventListener(homePrimaryEndEvent, play);
      waitTimer = setTimeout(play, ledgerWaitMs);
    } else {
      play();
    }
    return () => {
      window.removeEventListener(homePrimaryEndEvent, play);
      clearTimeout(waitTimer);
      cancelLoad?.();
      stop?.();
    };
  }, [motion]);

  function keyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    // Document order (a selector list may come back grouped by selector).
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("*")].filter((element) => element.matches(focusable));
    if (!items.length) return;
    const first = items[0];
    const lastItem = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !event.currentTarget.contains(document.activeElement))) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && (document.activeElement === lastItem || !event.currentTarget.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  function backdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  const [width, height] = variant === "desktop" ? [120, 126] : [98, 103];
  return (
    <dialog
      aria-describedby={bodyId}
      aria-labelledby={titleId}
      aria-modal="true"
      className={styles.overlay}
      data-milestone-celebration={item.kind}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={backdropClick}
      onKeyDown={keyDown}
      ref={dialogRef}
      role="dialog"
    >
      <div className={styles.paper}>
        <div className={styles.skipRow}>
          <PixelButton emphasis="secondary" onClick={onClose} type="button">{t("skip")}</PixelButton>
        </div>
        <div
          aria-hidden="true"
          className={styles.mimiku}
          data-celebration-variant={variant}
          ref={sheetRef}
          style={{ width, height, "--sheet-frames": motion.frames, backgroundImage: `url(/pixel-ui/v1/${motion.asset_id})` } as CSSProperties}
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size pixel art at an exact 2× scale */}
        <img alt="" aria-hidden="true" className={styles.icon} height={96} src={`/pixel-ui/v1/icons/ui/${view.icon}.png`} width={96} />
        <h2 className={styles.title} id={titleId}>{t(`title.${view.key}`)}</h2>
        <p className={styles.body} id={bodyId}>{t(`body.${view.key}`, { chest: item.space_name ?? "" })}</p>
        {more > 0 && <p className={styles.more}><Link href="/app/adventure-log" onClick={onClose}>{t("more", { count: more })}</Link></p>}
        <div className={styles.actions}>
          <PixelButton emphasis="primary" data-celebration-primary="" onClick={onClose} type="button">{t("continue")}</PixelButton>
          <Link className={styles.logLink} href="/app/adventure-log" onClick={onClose}>{t("openLog")}</Link>
        </div>
      </div>
    </dialog>
  );
}
