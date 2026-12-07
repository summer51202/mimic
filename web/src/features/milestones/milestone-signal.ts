"use client";

/**
 * Phase milestones §5.1: moments after which the celebration overlay re-reads `pending`
 * (route changes are observed by the overlay itself).
 */
export const milestoneCheckEvent = 'mimic:milestone-check';

/**
 * motion-timing.json `primary_exclusion`: while a celebration is open, `<html data-primary-celebration>`
 * is set and this event fires with `{ active }`, so Home pauses Mimiku idle and class features.
 */
export const celebrationEvent = 'mimic:celebration';
export const celebrationAttribute = 'data-primary-celebration';

/** Fired by Home when its ledger primary ends, so a waiting celebration may start. */
export const homePrimaryEndEvent = 'mimic:home-primary-end';

export function requestMilestoneCheck() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(milestoneCheckEvent));
}

export function celebrationActive() {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute(celebrationAttribute);
}

export function setCelebrationActive(active: boolean) {
  document.documentElement.toggleAttribute(celebrationAttribute, active);
  window.dispatchEvent(new CustomEvent(celebrationEvent, { detail: { active } }));
}

/**
 * V7: while set on `<html>`, celebrations wait. The value is the page they wait out: the next page
 * change (a different pathname) clears it and the overlay reads `pending` as usual.
 */
export const celebrationDeferredAttribute = 'data-celebration-deferred';

/** Used by Home while the class picker is (or was, during this page view) shown. */
export function deferCelebrationUntilNavigation() {
  if (typeof document !== 'undefined') document.documentElement.setAttribute(celebrationDeferredAttribute, window.location.pathname);
}

/** True while a deferral holds for the current page; a deferral from an earlier page is cleared. */
export function celebrationDeferred() {
  if (typeof document === 'undefined') return false;
  const page = document.documentElement.getAttribute(celebrationDeferredAttribute);
  if (page === null) return false;
  if (page === window.location.pathname) return true;
  document.documentElement.removeAttribute(celebrationDeferredAttribute);
  return false;
}
