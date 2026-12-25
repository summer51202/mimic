"use client";

/** A full page load in place of this one: nothing the router remembers is used again. */
export function replacePage(path: string): void {
  window.location.replace(path);
}
