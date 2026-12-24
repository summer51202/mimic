"use client";

import { useEffect, useState, type RefObject } from "react";

/** Smaller movements are a finger resting on the page, not a scroll. */
const THRESHOLD = 4;
const IDLE_MS = 600;

/**
 * True while the page is being scrolled down, so that a floating control can leave the content free. It comes back on a
 * scroll up, 0.6 s after the last movement, and at the end of the page. It never leaves while the keyboard is on it.
 */
export function useHideOnScroll(enabled: boolean, control: RefObject<HTMLElement | null>): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let last = window.scrollY;
    let idle: number | undefined;
    const show = () => { window.clearTimeout(idle); setHidden(false); };
    const scrolled = () => {
      const now = window.scrollY;
      const moved = now - last;
      if (Math.abs(moved) >= THRESHOLD) {
        last = now;
        const atEnd = now + window.innerHeight >= document.documentElement.scrollHeight - 2;
        if (moved < 0 || now <= 0 || atEnd || control.current?.matches(":focus-visible")) { show(); return; }
        setHidden(true);
      }
      window.clearTimeout(idle);
      idle = window.setTimeout(() => setHidden(false), IDLE_MS);
    };
    // Tab may reach the control while it is away.
    const focused = (event: FocusEvent) => { if (control.current && event.target === control.current) show(); };
    window.addEventListener("scroll", scrolled, { passive: true });
    document.addEventListener("focusin", focused);
    return () => {
      window.removeEventListener("scroll", scrolled);
      document.removeEventListener("focusin", focused);
      show();
    };
  }, [enabled, control]);
  return hidden;
}
