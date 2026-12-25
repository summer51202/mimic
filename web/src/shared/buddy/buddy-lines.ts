import { useEffect } from "react";

/** What the page on screen can say. Pages without lines of their own leave Mimiku its general one. */
let current: { page: string; lines: string[] } | null = null;
const turns = new Map<string, number>();

/** Lines come from data the page has loaded anyway; see `page-lines.ts`. */
export function useBuddyLines(page: string, lines: string[]) {
  useEffect(() => {
    const mine = { page, lines };
    current = mine;
    return () => { if (current === mine) current = null; };
  });
}

/** One after the other, each list with its own turn. */
export function takeTurn(list: string, lines: string[]): string {
  const turn = turns.get(list) ?? 0;
  turns.set(list, turn + 1);
  return lines[turn % lines.length];
}

export function nextPageLine(idle: string): string {
  return current?.lines.length ? takeTurn(current.page, current.lines) : idle;
}

/** For tests: every list starts again at its first line. */
export function resetTurns() {
  turns.clear();
}
