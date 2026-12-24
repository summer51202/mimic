"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * One tip at a time for the marks of a chart. A mouse or the keyboard shows it by being on a mark; a tap shows it until
 * the next tap elsewhere. The marks carry the same words as their label, so the tip itself is only for the eye.
 */
export function useChartTip<T extends HTMLElement>() {
  const chart = useRef<T>(null);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (shown === null) return;
    const outside = (event: PointerEvent) => { if (!(event.target instanceof Node && chart.current?.contains(event.target))) setShown(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setShown(null); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [shown]);
  const show = (index: number) => () => setShown(index);
  const hide = () => setShown(null);
  return { chart, shown, on: (index: number) => ({ onMouseEnter: show(index), onMouseLeave: hide, onFocus: show(index), onBlur: hide, onClick: show(index) }) };
}

/** `column` of `columns`: near an edge the tip lines up with it, so it never widens the page. */
export function ChartTip({ column, columns, children }: { column: number; columns: number; children: ReactNode }) {
  return <span className="analysis-tip" aria-hidden="true" data-side={column < 2 ? 'start' : column >= columns - 2 ? 'end' : undefined}>{children}</span>;
}
