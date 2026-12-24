/**
 * Accuracy check of the shared-spending sentence (docs/superpowers/specs/2026-12-25-phase-shared-text-entry-design.md §6).
 * Calls the real Groq API with made-up sentences and names; never part of CI.
 *   npm run llm:eval:shared -- [--env-file ../../../backend/.env] [--model name] [--only id,id] [--out result.json]
 * Only GROQ_API_KEY is read from the env file; it is never printed or written. Both models run side by side, without fallback.
 */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { parseEnv } from 'util';
import { DEFAULT_FALLBACK_MODEL, DEFAULT_MODEL, GroqProvider } from '../../src/modules/llm/groq.provider';
import { LlmAttempt } from '../../src/modules/llm/llm.types';
import { CATEGORY_CATALOG } from '../../src/modules/taxonomy/system-taxonomy';
import { readSharedTextAnswer, SHARED_TEXT_SYSTEM_PROMPT, SharedTextEntry, sharedTextSchema, sharedTextUserMessage } from '../../src/modules/shared-expenses/shared-text-parse';

interface Expected { amount: number; payer: Array<string | null>; refund?: boolean }
interface Case { id: string; locale: string; currency: string; kind: string; text: string; expect: Expected[] }
interface Result { item: Case; entries: SharedTextEntry[] | null; error?: string; ms: number }

const args = process.argv.slice(2);
const option = (name: string) => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args[at + 1]; };
const file = JSON.parse(readFileSync(join(__dirname, 'shared-cases.json'), 'utf8')) as { today: string; cases: Case[] };
const only = option('only')?.split(',');
const cases = file.cases.filter(item => !only || only.includes(item.id));
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const categories = CATEGORY_CATALOG.filter(term => term.systemKey !== 'category.uncategorized');
const ids = categories.map(term => term.id);
const SPACING_MS = 6_500; // about 9 requests a minute
const total = (entry: SharedTextEntry) => Number(entry.amount_parts.reduce((sum, part) => sum + part, 0).toFixed(4));

async function runModel(apiKey: string, model: string): Promise<Result[]> {
  let attempt: LlmAttempt | null = null; let wait = 0;
  const provider = new GroqProvider({ apiKey, models: [model], onAttempt: value => { attempt = value; },
    fetch: (async (url: string, init: RequestInit) => {
      const response = await fetch(url, init);
      if (response.status === 429) wait = Number(response.headers.get('retry-after') ?? 20) * 1000 + 500;
      return response;
    }) as typeof fetch });
  const results: Result[] = [];
  for (const item of cases) {
    const started = Date.now(); let entries: SharedTextEntry[] | null = null; let error: string | undefined;
    for (let tries = 0; tries < 8; tries++) {
      wait = 0; error = undefined;
      try {
        entries = readSharedTextAnswer(await provider.completeJson({ system: SHARED_TEXT_SYSTEM_PROMPT, schema: sharedTextSchema(ids), timeoutMs: 20_000,
          user: sharedTextUserMessage({ today: file.today, currency: item.currency, text: item.text,
            categories: categories.map(term => ({ id: term.id, name: term.translations[item.locale] ?? term.name })) }) }), ids);
        if (!entries) error = 'SCHEMA';
      } catch { error = String((attempt as LlmAttempt | null)?.status); }
      if (!wait) break;
      if (wait > 120_000) { console.error(`${model}: stopped, the daily quota is used up (retry after ${Math.round(wait / 1000)} s)`); return results; }
      await sleep(wait);
    }
    results.push({ item, entries, error, ms: (attempt as LlmAttempt | null)?.ms ?? 0 });
    await sleep(Math.max(0, SPACING_MS - (Date.now() - started)));
  }
  return results;
}

/** Entries are compared in the order of the text. */
function score(results: Result[]) {
  const tally = { valid: 0, several: 0, entries: 0, amount: 0, payer: 0, refund: 0 };
  const failures: unknown[] = [];
  for (const { item, entries, error } of results) {
    const wrong: string[] = [];
    if (entries) tally.valid++; else wrong.push('schema');
    if (entries?.length && entries.length > 1 === item.expect.length > 1) tally.several++; else wrong.push('one-or-several');
    item.expect.forEach((expected, index) => {
      const actual = entries?.[index]; tally.entries++;
      if (actual && total(actual) === expected.amount) tally.amount++; else wrong.push('amount');
      if (actual && expected.payer.includes(actual.payer_text)) tally.payer++; else wrong.push('payer');
      if (actual && actual.is_refund_or_income === (expected.refund === true)) tally.refund++; else wrong.push('refund');
    });
    if (wrong.length) failures.push({ id: item.id, wrong, text: item.text, error, expected: item.expect,
      actual: entries?.map(entry => ({ title: entry.title, amount: total(entry), payer: entry.payer_text, refund: entry.is_refund_or_income })) });
  }
  const pct = (part: number, whole: number) => whole ? `${(part / whole * 100).toFixed(1)}% (${part}/${whole})` : '-';
  const ms = results.map(result => result.ms).sort((a, b) => a - b);
  return { failures, table: { schema: pct(tally.valid, results.length), one_or_several: pct(tally.several, results.length), amount: pct(tally.amount, tally.entries),
    payer_text: pct(tally.payer, tally.entries), refund: pct(tally.refund, tally.entries), median_ms: String(ms[Math.floor(ms.length / 2)] ?? 0) } };
}

async function main() {
  const apiKey = parseEnv(readFileSync(option('env-file') ?? join(__dirname, '../../.env'), 'utf8')).GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error('GROQ_API_KEY is not set in the env file');
  const models = option('model') ? [option('model')!] : [DEFAULT_MODEL, DEFAULT_FALLBACK_MODEL];
  const runs = await Promise.all(models.map(async model => { const results = await runModel(apiKey, model); return { model, results, ...score(results) }; }));
  for (const run of runs) {
    console.log(`\n## ${run.model}: ${run.results.length} of ${cases.length} sentences`);
    for (const [name, value] of Object.entries(run.table)) console.log(`${name}\t${value}`);
    for (const failure of run.failures) console.log(JSON.stringify(failure));
  }
  const out = option('out');
  if (out) writeFileSync(out, `${JSON.stringify({ today: file.today, runs }, null, 2)}\n`);
}
void main().catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
