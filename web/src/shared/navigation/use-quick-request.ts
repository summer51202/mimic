"use client";

import { useSearchParams } from "next/navigation";

/**
 * Whether the address still asks for the record dialog. The server's answer (`quick`) stays true after the dialog has
 * closed, because closing only changes the address, so a later `?quick=1` would not look like a new request without this.
 */
export function useQuickRequest(quick: boolean): boolean {
  const search = useSearchParams();
  return quick && search.get("quick") === "1";
}
