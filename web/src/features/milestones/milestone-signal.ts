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
