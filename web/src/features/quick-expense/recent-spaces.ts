import { parseRecent, pushRecent } from './quick-expense-sections';

// Most recently used chests, newest first. The earlier build kept one id under `legacyRecentKey`.
const recentKey = 'mimic_recent_expense_spaces';
const legacyRecentKey = 'mimic_recent_expense_space';
export function readRecentRaw() {
  try { return `${window.localStorage.getItem(recentKey) ?? ''}\n${window.localStorage.getItem(legacyRecentKey) ?? ''}`; }
  catch { return ''; }
}
export function readRecent(raw: string) {
  const [list = '', legacy = ''] = raw.split('\n');
  return parseRecent(list, legacy);
}
export function rememberRecent(id: string) {
  try {
    window.localStorage.setItem(recentKey, JSON.stringify(pushRecent(readRecent(readRecentRaw()), id)));
    window.localStorage.setItem(legacyRecentKey, id);
  } catch { /* A storage policy cannot prevent navigation. */ }
}
