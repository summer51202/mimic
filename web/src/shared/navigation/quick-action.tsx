"use client";

import { createContext, useContext, useEffect, useRef } from "react";

export type RegisterQuickAction = (open: () => void) => () => void;

/** Lets the page on screen take over the floating record button. The app shell provides it. */
export const QuickActionContext = createContext<RegisterQuickAction | null>(null);

/**
 * While `enabled`, the floating button is a real button that calls `open` instead of a link to `?quick=1`.
 * The record dialog then opens at once, offline too, and the address stays as it is.
 */
export function useQuickAction(enabled: boolean, open: () => void) {
  const register = useContext(QuickActionContext);
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  useEffect(() => (enabled && register ? register(() => latest.current()) : undefined), [enabled, register]);
}
