import { useSyncExternalStore } from "react";

import type { BuddyPlace } from "./buddy-state";

/** All of it is kept per device. */
const hiddenKey = "mimic.buddy.hidden";
const quietKey = "mimic.buddy.quiet";
const placeKey = "mimic.buddy.place";
const changed = "mimic:buddy-changed";
export const recordSaved = "mimic:record-saved";

/** Where a new expense has been saved: Mimiku is happy about it. */
export function announceRecordSaved() {
  window.dispatchEvent(new Event(recordSaved));
}

/** On unless switched off: the storage holds the key only while it is off. */
function deviceSwitch(offKey: string) {
  // The choice still counts for this visit when storage is unavailable.
  let offHere = false;
  function isOn() {
    try {
      return localStorage.getItem(offKey) !== "true";
    } catch {
      return !offHere;
    }
  }
  function set(on: boolean) {
    offHere = !on;
    try {
      if (on) localStorage.removeItem(offKey);
      else localStorage.setItem(offKey, "true");
    } catch {
      // Kept in `offHere`.
    }
    window.dispatchEvent(new Event(changed));
  }
  return { isOn, set };
}

export const { isOn: isBuddyShown, set: setBuddyShown } = deviceSwitch(hiddenKey);
/** Whether Mimiku says something when a record is saved. At a tap it always does. */
export const { isOn: speaksWhenSaved, set: setSpeaksWhenSaved } = deviceSwitch(quietKey);

function subscribe(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useBuddyShown() {
  return useSyncExternalStore(subscribe, isBuddyShown, () => true);
}

export function useSpeaksWhenSaved() {
  return useSyncExternalStore(subscribe, speaksWhenSaved, () => true);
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
