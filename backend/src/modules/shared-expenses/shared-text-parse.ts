import { CategoryChoice, readTextAnswer, TEXT_SYSTEM_PROMPT, TextEntry, textSchema, textUserMessage } from '../personal-imports/text-parse';

/**
 * One shared expense from a sentence (docs/superpowers/specs/2026-12-25-phase-shared-text-entry-design.md §2, §3). Pure
 * functions. The model never sees the members: it copies the words that name the payer, and the match is made here.
 */
export const PAYER_TEXT_MAX = 200;

export const SHARED_TEXT_SYSTEM_PROMPT = `${TEXT_SYSTEM_PROMPT}

These expenses are shared by several people, so each entry also has payer_text:
9. payer_text: the name or word for the person who paid, copied exactly as written in the text (小明先付 -> "小明", Ken paid -> "Ken", 健が払った -> "健", 媽媽買單 -> "媽媽"). Copy only the name, without the words for paying. Never guess, translate or change it.
10. payer_text is null when the text does not say who paid, or when the writer paid (我, 我付, I paid, my treat, 私が払った). Someone who only took part, received something, or is the reason for the purchase did not pay (和小明吃飯 -> null, a gift for Ken -> null). A shop is never the payer.
11. Who paid for an entry applies to that entry only, unless the text says the same person paid for everything. Leave the payer out of the title.`;

export interface SharedTextEntry extends TextEntry { payer_text: string | null }

export function sharedTextSchema(categoryIds: string[]) {
  const schema = textSchema(categoryIds) as unknown as { properties: { entries: { items: { properties: Record<string, unknown>; required: string[] } } } };
  const { items } = schema.properties.entries;
  return { ...schema, properties: { entries: { ...schema.properties.entries, items: { ...items,
    properties: { ...items.properties, payer_text: { type: ['string', 'null'] } }, required: [...items.required, 'payer_text'] } } } };
}

/** What leaves the server is the same as for personal spending: no member, name or chest. */
export const sharedTextUserMessage = (input: { today: string; currency: string; categories: CategoryChoice[]; text: string }) => textUserMessage(input);

/** The answer as entries, or null when it breaks the schema. */
export function readSharedTextAnswer(answer: unknown, categoryIds: string[]): SharedTextEntry[] | null {
  const list = (answer as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(list)) return null;
  const payers: Array<string | null> = []; const plain: unknown[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null || !('payer_text' in item)) return null;
    const { payer_text: payer, ...rest } = item as Record<string, unknown>;
    if (payer !== null && (typeof payer !== 'string' || payer.length > PAYER_TEXT_MAX)) return null;
    payers.push(payer === null ? null : payer.trim() || null); plain.push(rest);
  }
  const entries = readTextAnswer({ ...(answer as object), entries: plain }, categoryIds);
  return entries && entries.map((entry, index) => ({ ...entry, payer_text: payers[index] }));
}

export interface PayerCandidate { userId: string; displayName: string }
export type PayerStatus = 'DEFAULT_ME' | 'MATCHED' | 'NOT_FOUND' | 'AMBIGUOUS';
export interface PayerMatch { status: PayerStatus; user_id: string; text: string | null }

/** Words for paying that may still follow the name. */
const PAYING_WORDS = [
  '先付錢', '先付了', '先付', '付錢', '付款', '付了', '付的', '付', '先出', '出錢', '出了', '出的', '出', '請客', '請的', '請', '買單', '埋單', '結帳',
  '代墊', '先墊', '墊的', '墊',
  'paid', 'pays', 'treated', "'s treat",
  'が払いました', 'が払った', 'が支払いました', 'が支払った', 'が出した', 'がおごった', 'のおごり', '払い',
].sort((a, b) => b.length - a.length);
/** The writer. The model answers null for these; this catches it when it copies them anyway. */
const SELF = new Set(['我', '我自己', '自己', '本人', 'i', 'me', 'myself', '私', '僕', '俺', '自分']);

const normalize = (value: string) => value.normalize('NFKC').replace(/’/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
function withoutPayingWord(value: string): string {
  const word = PAYING_WORDS.find(item => value.endsWith(item));
  return word ? value.slice(0, -word.length).trim() : value;
}

const HAN = '\\p{Script=Han}';
/** One Chinese character or at most two letters: too short to be looked for inside other words. */
const isShort = (name: string) => [...name].length === 1 || /^[a-z]{1,2}$/.test(name);
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Fix round 6: whether `name` stands in `text` as a name of its own, with no Chinese character or letter on either side
 * (安 is not in 安排, Al is not in Alex). A word for paying may follow it directly; a short name needs one.
 */
function standsIn(name: string, text: string): boolean {
  const after = isShort(name) ? '\\s*[付出買請]' : `(?:\\s*[付出買請]|(?![${HAN}\\p{Script=Latin}]))`;
  return new RegExp(`(?<![${HAN}\\p{Script=Latin}])${escape(name)}${after}`, 'u').test(text);
}

/** Fix round 7: the ends of a name with two Chinese characters or more, so 王小明 is also found as 小明. */
function endings(name: string): string[] {
  const chars = [...(new RegExp(`[${HAN}]{2,}$`, 'u').exec(name)?.[0] ?? '')];
  return chars.slice(1).map((_, index) => chars.slice(index).join(''));
}

/** 健さん is 健. */
const withoutHonorific = (name: string) => name.replace(/(?<=.)(?:さん|くん|ちゃん)$/u, '');

/** Spec §3. `user_id` always has a value: the caller, unless exactly one member matches. */
export function matchPayer(payerText: string | null, members: PayerCandidate[], callerId: string): PayerMatch {
  const caller = (status: PayerStatus): PayerMatch => ({ status, user_id: callerId, text: payerText });
  const written = normalize(payerText ?? '');
  const name = withoutPayingWord(written);
  if (!name) return caller('DEFAULT_ME');
  const people = members.map(member => ({ id: member.userId, name: normalize(member.displayName) })).filter(person => person.name);
  // The whole text first: a name may itself end in a paying word (小出).
  let found = people.filter(person => person.name === written);
  if (!found.length) found = people.filter(person => person.name === name);
  if (!found.length) found = people.filter(person => person.name === withoutHonorific(name));
  if (!found.length && SELF.has(name)) return caller('DEFAULT_ME');
  if (!found.length) found = people.filter(person => standsIn(person.name, written) || standsIn(name, person.name));
  if (!found.length) found = people.filter(person => endings(person.name).some(end => end === withoutHonorific(name) || standsIn(end, written)));
  if (!found.length) return caller('NOT_FOUND');
  if (found.length > 1) return caller('AMBIGUOUS');
  return found[0].id === callerId ? caller('DEFAULT_ME') : { status: 'MATCHED', user_id: found[0].id, text: payerText };
}
