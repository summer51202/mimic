import type { Ref } from "react";

import styles from "./buddy-speech.module.css";

export type Box = { left: number; top: number; width: number; height: number };
export type SpeechPlace = { left: number; top: number; side: "left" | "right"; below: boolean; tail: number };

export const speechTiming = { shown: 2500, leaving: 150 } as const;
/** From the edges of the window. */
const edge = 8;
/** Between the bubble and Mimiku; the pointer hangs into it. */
const distance = 20;
/** The tip of the pointer, from the bubble's edge on Mimiku's side, and the nearest it may come to either edge. */
const tip = 28;
const tipMin = 11;
const tipMax = 26;
const raised = "--mimic-buddy-speech-clearance";

/**
 * Above Mimiku with the pointer at the middle of its head, inside the window. Below it, pointing up, where the room
 * between `top` and Mimiku is too low.
 */
export function placeSpeech(mimiku: Box, size: { width: number; height: number }, width: number, top: number): SpeechPlace {
  const head = mimiku.left + mimiku.width / 2;
  const side = head < width / 2 ? "left" : "right";
  const wanted = side === "left" ? head - tip : head + tip - size.width;
  const left = Math.round(Math.max(edge, Math.min(wanted, width - edge - size.width)));
  const fromSide = side === "left" ? head - left : left + size.width - head;
  const above = Math.round(mimiku.top - distance - size.height);
  const below = above < top;
  return {
    left, side, below, top: below ? Math.round(mimiku.top + mimiku.height + distance) : above,
    tail: Math.round(Math.max(tipMin, Math.min(fromSide, size.width - tipMax))),
  };
}

/** Real text beside the drawing, read out by screen readers. The empty region stays mounted, or nothing is announced. */
export function BuddySpeech({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div aria-live="polite" className={styles.speech} data-mimiku-speech ref={ref} role="status">
      <span className={styles.text} />
      <svg aria-hidden="true" className={styles.tail} shapeRendering="crispEdges" viewBox="0 0 6 6">
        <path className={styles.ink} d="M0 0h6v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1z" />
        <path className={styles.paper} d="M1 0h4v1h-1v1h-1v1h-1v1h-1z" />
      </svg>
    </div>
  );
}

/** Shows one sentence at a time in a mounted `BuddySpeech`. */
export function createSpeech(root: HTMLElement) {
  const text = root.querySelector("span")!;
  const page = document.documentElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mimiku: (() => Box) | null = null;

  function place() {
    if (!mimiku) return;
    const size = { width: root.offsetWidth, height: root.offsetHeight };
    const at = placeSpeech(mimiku(), size, page.clientWidth, parseFloat(getComputedStyle(root).scrollMarginTop) || edge);
    root.dataset.side = at.side;
    root.dataset.below = String(at.below);
    root.style.left = `${at.left}px`;
    root.style.top = `${at.top}px`;
    root.style.setProperty("--tail", `${at.tail}px`);
    // The "saved" notice stands where Mimiku speaks at the foot of a page: it makes room.
    const notice = document.querySelector('[data-pixel-toast][data-open="true"]')?.getBoundingClientRect();
    if (notice && notice.top < at.top + size.height + distance && notice.bottom > at.top
      && notice.left < at.left + size.width && notice.right > at.left) {
      page.style.setProperty(raised, `${window.innerHeight - at.top + edge}px`);
    }
  }

  function hush() {
    clearTimeout(timer);
    mimiku = null;
    text.textContent = "";
    delete root.dataset.speaking;
    page.style.removeProperty(raised);
  }

  function say(line: string, where: () => Box, calm: boolean) {
    clearTimeout(timer);
    mimiku = where;
    text.textContent = line;
    root.dataset.calm = String(calm);
    place();
    root.dataset.speaking = "on";
    timer = setTimeout(() => {
      if (calm) return hush();
      root.dataset.speaking = "leaving";
      timer = setTimeout(hush, speechTiming.leaving);
    }, speechTiming.shown);
  }

  return { say, place, hush };
}
export type Speech = ReturnType<typeof createSpeech>;
