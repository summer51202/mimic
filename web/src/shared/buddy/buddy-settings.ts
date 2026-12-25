import { useSyncExternalStore } from "react";

import type { BuddyPlace } from "./buddy-state";

/** Both are kept per device. */
const hiddenKey = "mimic.buddy.hidden";
const placeKey = "mimic.buddy.place";
const changed = "mimic:buddy-changed";
export const recordSaved = "mimic:record-saved";

/** Where a new expense has been saved: Mimiku is happy about it. */
export function announceRecordSaved() {
  window.dispatchEvent(new Event(recordSaved));
}

// The choice still counts for this visit when storage is unavailable.
let hiddenHere = false;

function isShown() {
  try {
    return localStorage.getItem(hiddenKey) !== "true";
  } catch {
    return !hiddenHere;
  }
}

export function setBuddyShown(shown: boolean) {
  hiddenHere = !shown;
  try {
    if (shown) localStorage.removeItem(hiddenKey);
    else localStorage.setItem(hiddenKey, "true");
  } catch {
    // Kept in `hiddenHere`.
  }
  window.dispatchEvent(new Event(changed));
}

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useBuddyShown() {
  return useSyncExternalStore(subscribe, isShown, () => true);
}

export function readBuddyPlace(): BuddyPlace {
  try {
    const { side, ratio } = JSON.parse(localStorage.getItem(placeKey) ?? "null") ?? {};
    if ((side === "left" || side === "right") && typeof ratio === "number" && ratio >= 0 && ratio <= 1) return { side, ratio };
  } catch {
    // Not readable: the usual place.
  }
  return { side: "left", ratio: 1 };
}

export function saveBuddyPlace({ side, ratio }: BuddyPlace) {
  try {
    localStorage.setItem(placeKey, JSON.stringify({ side, ratio }));
  } catch {
    // Mimiku stays there for this visit.
  }
}
