/**
 * Import P1 (docs/superpowers/specs/2026-12-15-phase-import-p1-design.md §4): reading a CSV file in the browser.
 * Pure functions; the file never leaves the device.
 */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 2000;
export type ImportEncoding = 'UTF-8' | 'Big5' | 'Shift_JIS';
export const IMPORT_ENCODINGS: ImportEncoding[] = ['UTF-8', 'Big5', 'Shift_JIS'];
const decoderLabel: Record<ImportEncoding, string> = { 'UTF-8': 'utf-8', Big5: 'big5', Shift_JIS: 'shift_jis' };

export type DecodeResult = { ok: true; text: string; encoding: ImportEncoding } | { ok: false };

/** UTF-8 first (BOM removed); a replacement character means it was not UTF-8, so Big5 is tried next. */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array, forced?: ImportEncoding): DecodeResult {
  const order: ImportEncoding[] = forced ? [forced] : ['UTF-8', 'Big5'];
  for (const encoding of order) {
    let text: string;
    try { text = new TextDecoder(decoderLabel[encoding]).decode(bytes); } catch { continue; }
    if (!forced && text.includes('�')) continue;
    return { ok: true, text: text.replace(/^﻿/, ''), encoding };
  }
  return { ok: false };
}

export type Delimiter = ',' | ';' | '\t';

/** Comma unless semicolons or tabs split the first lines more consistently. Quoted text is ignored. */
export function detectDelimiter(text: string): Delimiter {
  const lines = text.split(/\r\n|\n|\r/).filter(line => line.trim() !== '').slice(0, 20);
  let best: Delimiter = ','; let bestScore = 0;
  for (const delimiter of [',', ';', '\t'] as Delimiter[]) {
    const counts = lines.map(line => line.replace(/"[^"]*"/g, '').split(delimiter).length - 1);
    const typical = counts.filter(count => count > 0);
    if (!typical.length) continue;
    const mode = mostCommon(typical);
    const score = counts.filter(count => count === mode).length * (mode > 0 ? 1 : 0);
    if (score > bestScore || (score === bestScore && delimiter === ',')) { best = delimiter; bestScore = score; }
  }
  return best;
}

/** RFC 4180 style: quoted fields, delimiters and line breaks inside quotes, "" for a quote. Blank lines are dropped. */
export function parseCsv(text: string, delimiter: Delimiter = detectDelimiter(text)): string[][] {
  const out: string[][] = [];
  let row: string[] = []; let cell = ''; let quoted = false; let wasQuoted = false;
  const endCell = () => { row.push(wasQuoted ? cell : cell.trim()); cell = ''; wasQuoted = false; };
  const endRow = () => { endCell(); if (row.some(value => value.trim() !== '')) out.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell.trim() === '') { quoted = true; wasQuoted = true; cell = ''; }
    else if (c === delimiter) endCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else cell += c;
  }
  if (cell !== '' || row.length) endRow();
  return out;
}

function width(row: string[]) {
  let n = row.length;
  while (n > 0 && row[n - 1].trim() === '') n--;
  return n;
}

function mostCommon(values: number[]) {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
}

/**
 * Banks often put a title and an account line above the table. The header is the first row whose width
 * (columns up to the last filled one) matches most of the rows after it.
 */
export function detectHeaderRow(rows: string[][]): number {
  if (rows.length < 2) return 0;
  const widths = rows.map(width);
  for (let i = 0; i < Math.min(rows.length - 1, 30); i++) {
    if (widths[i] < 2) continue;
    // Data rows often leave trailing cells empty (a blank deposit column), so a header is the first row at
    // least as wide as most of the rows under it, not only one exactly as wide.
    const after = widths.slice(i + 1);
    const fits = after.filter(w => w >= 2 && w <= widths[i]).length;
    if (fits * 2 > after.length) return i;
  }
  return 0;
}

export interface CsvTable { header: string[]; rows: string[][]; headerIndex: number; columns: number }

export function tableFrom(rows: string[][], headerIndex: number): CsvTable {
  const header = rows[headerIndex] ?? [];
  const body = rows.slice(headerIndex + 1);
  const columns = Math.max(width(header), ...body.map(width), 0);
  const pad = (row: string[]) => Array.from({ length: columns }, (_, i) => row[i] ?? '');
  return { header: pad(header), rows: body.map(pad), headerIndex, columns };
}
