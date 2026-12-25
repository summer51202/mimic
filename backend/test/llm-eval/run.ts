/**
 * Import P2 accuracy check (spec §8). Calls the real Groq API with made-up sentences; never part of CI.
 *   npm run llm:eval -- [--env-file ../../../backend/.env] [--model name] [--only id,id] [--out result.json]
 * Only GROQ_API_KEY is read from the env file; it is never printed or written. Runs the main and the fallback model side
 * by side, each on its own (no fallback), and waits for Groq's per-minute limits.
 */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { parseEnv } from 'util';
import { DEFAULT_FALLBACK_MODEL, DEFAULT_MODEL, GroqProvider } from '../../src/modules/llm/groq.provider';
import { LlmAttempt } from '../../src/modules/llm/llm.types';
import { buildTextRows, readTextAnswer, TEXT_SYSTEM_PROMPT, TextEntry, textSchema, textUserMessage } from '../../src/modules/personal-imports/text-parse';
import { CATEGORY_CATALOG } from '../../src/modules/taxonomy/system-taxonomy';

interface Expected { amount: number; date: string; category: Array<string | null>; date_stated?: boolean; refund?: boolean; currency_mismatch?: boolean }
interface Case { id: string; locale: string; currency: string; kind: string; text: string; expect: Expected[] }
interface Actual { title: string; written: string; amount: number; parts: number[]; date: string | null; dateAssumed: boolean; category: string | null; refund: boolean; unverified: boolean; currency: boolean }
interface Result { id: string; kind: string; text: string; valid: boolean; error?: string; ms: number; promptTokens: number; completionTokens: number; expected: Expected[]; actual: Actual[] }

const args = process.argv.slice(2);
const option = (name: string) => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args[at + 1]; };
const file = JSON.parse(readFileSync(join(__dirname, 'cases.json'), 'utf8')) as { today: string; cases: Case[] };
const only = option('only')?.split(',');
const cases = file.cases.filter(item => !only || only.includes(item.id));
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const categories = CATEGORY_CATALOG.filter(term => term.systemKey !== 'category.uncategorized');
const keyOf = new Map(categories.map(term => [term.id, term.systemKey.replace('category.', '')]));
const SPACING_MS = 6_500; // 10 requests a minute

async function runModel(apiKey: string, model: string): Promise<Result[]> {
  let attempt: LlmAttempt | null = null; let wait = 0; let detail = '';
  const provider = new GroqProvider({ apiKey, models: [model], onAttempt: value => { attempt = value; },
    fetch: (async (url: string, init: RequestInit) => {
      const response = await fetch(url, init);
      if (response.status === 429) wait = Number(response.headers.get('retry-after') ?? 20) * 1000 + 500;
      if (!response.ok) detail = ((await response.clone().json().catch(() => ({}))) as { error?: { message?: string } }).error?.message?.slice(0, 300) ?? '';
      return response;
    }) as typeof fetch });
  const results: Result[] = [];
  for (const item of cases) {
    const ids = categories.map(term => term.id);
    const started = Date.now(); let entries: TextEntry[] | null = null; let error: string | undefined;
    for (let tries = 0; tries < 8; tries++) {
      wait = 0; error = undefined; detail = '';
      try {
        const answer = await provider.completeJson({ system: TEXT_SYSTEM_PROMPT, schema: textSchema(ids), timeoutMs: 20_000,
          user: textUserMessage({ today: file.today, currency: item.currency, text: item.text,
            categories: categories.map(term => ({ id: term.id, name: term.translations[item.locale] ?? term.name })) }) });
        entries = readTextAnswer(answer, ids);
        if (!entries) error = 'SCHEMA';
      } catch { error = `${attempt!.status} ${detail}`; }
      if (!wait) break;
      if (wait > 120_000) { console.error(`${model}: stopped, the daily quota is used up (retry after ${Math.round(wait / 1000)} s)`); return results; }
      await sleep(wait);
    }
    const last = attempt as LlmAttempt | null;
    const rows = entries ? buildTextRows(entries, { text: item.text, today: file.today, currency: item.currency }) : [];
    results.push({ id: item.id, kind: item.kind, text: item.text, valid: entries !== null, error, ms: last?.ms ?? 0,
      promptTokens: last?.promptTokens ?? 0, completionTokens: last?.completionTokens ?? 0, expected: item.expect,
      actual: rows.map((row, i) => ({ title: row.title, written: entries![i].title, amount: Number((entries![i].amount_parts.reduce((sum, part) => sum + part, 0)).toFixed(4)),
        parts: entries![i].amount_parts, date: row.occurredOn, dateAssumed: row.flags.includes('DATE_ASSUMED'),
        category: row.aiCategoryId ? keyOf.get(row.aiCategoryId)! : null, refund: row.flags.includes('REFUND_OR_INCOME'), unverified: row.flags.includes('AMOUNT_UNVERIFIED'), currency: row.flags.includes('CURRENCY_MISMATCH') })) });
    await sleep(Math.max(0, SPACING_MS - (Date.now() - started)));
  }
  return results;
}

/** Pairs each expected entry with an unused actual entry of the same amount (same date first). */
function score(results: Result[]) {
  const tally = { cases: results.length, valid: 0, count: 0, entries: 0, amount: 0, date: 0, category: 0, refund: 0, currency: 0, falseUnverified: 0, titleCurrency: 0 };
  const failures: Array<Record<string, unknown>> = [];
  for (const result of results) {
    if (result.valid) tally.valid++;
    // How often the model leaves the currency in the title; it is taken off afterwards.
    tally.titleCurrency += result.actual.filter(actual => actual.title !== actual.written.replace(/\s+/g, ' ').trim()).length;
    const countOk = result.valid && result.actual.length === result.expected.length;
    if (countOk) tally.count++;
    const free = [...result.actual]; const wrong = countOk ? [] : ['count'];
    for (const expected of result.expected) {
      tally.entries++;
      const same = free.filter(actual => actual.amount === expected.amount);
      const actual = same.find(item => item.date === expected.date) ?? same[0];
      if (!actual) { wrong.push('amount'); continue; }
      free.splice(free.indexOf(actual), 1);
      tally.amount++;
      if (actual.unverified) { tally.falseUnverified++; wrong.push('false-unverified'); }
      if (actual.date === expected.date && actual.dateAssumed === (expected.date_stated === false)) tally.date++; else wrong.push('date');
      if (expected.category.includes(actual.category)) tally.category++; else wrong.push('category');
      if (actual.refund === (expected.refund === true)) tally.refund++; else wrong.push('refund');
      if (actual.currency === (expected.currency_mismatch === true)) tally.currency++; else wrong.push('currency');
    }
    if (wrong.length) failures.push({ id: result.id, wrong: [...new Set(wrong)], text: result.text, error: result.error,
      expected: result.expected.map(e => `${e.amount} ${e.date}${e.date_stated === false ? ' (assumed)' : ''} ${e.category.join('|')}${e.refund ? ' refund' : ''}${e.currency_mismatch ? ' other currency' : ''}`),
      actual: result.actual.map(a => `${a.title} [${a.parts}]=${a.amount} ${a.date}${a.dateAssumed ? ' (assumed)' : ''} ${a.category}${a.refund ? ' refund' : ''}${a.unverified ? ' unverified' : ''}${a.currency ? ' other currency' : ''}`) });
  }
  const pct = (part: number, whole: number) => whole ? `${(part / whole * 100).toFixed(1)}% (${part}/${whole})` : '-';
  const good = results.filter(result => result.ms); const ms = good.map(result => result.ms).sort((a, b) => a - b);
  const mean = (values: number[]) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
  return { failures, table: { schema: pct(tally.valid, tally.cases), count: pct(tally.count, tally.cases), amount: pct(tally.amount, tally.entries),
    date: pct(tally.date, tally.entries), category: pct(tally.category, tally.entries), refund: pct(tally.refund, tally.entries), currency: pct(tally.currency, tally.entries),
    false_unverified: String(tally.falseUnverified), currency_in_title: String(tally.titleCurrency), mean_ms: String(mean(ms)), p95_ms: String(ms[Math.min(ms.length - 1, Math.ceil(ms.length * 0.95) - 1)] ?? 0),
    mean_prompt_tokens: String(mean(good.map(result => result.promptTokens))), mean_completion_tokens: String(mean(good.map(result => result.completionTokens))) } };
}

async function main() {
  const apiKey = parseEnv(readFileSync(option('env-file') ?? join(__dirname, '../../.env'), 'utf8')).GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error('GROQ_API_KEY is not set in the env file');
  const models = option('model') ? [option('model')!] : [DEFAULT_MODEL, DEFAULT_FALLBACK_MODEL];
  const runs = await Promise.all(models.map(async model => { const results = await runModel(apiKey, model); return { model, results, ...score(results) }; }));
  for (const run of runs) {
    console.log(`\n## ${run.model} — ${run.results.length} of ${cases.length} sentences`);
    for (const [name, value] of Object.entries(run.table)) console.log(`${name}\t${value}`);
    for (const failure of run.failures) console.log(JSON.stringify(failure));
  }
  const out = option('out');
  if (out) writeFileSync(out, `${JSON.stringify({ today: file.today, runs }, null, 2)}\n`);
}
void main().catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
