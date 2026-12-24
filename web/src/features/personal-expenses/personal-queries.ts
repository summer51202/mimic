import 'server-only';
import { z } from 'zod';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { taxonomyLocaleParam } from '@/shared/i18n/taxonomy-locale';
import { financialSpaceSchema } from '@/shared/api/financial-space-contracts';
import { personalMonthSchema } from '@/shared/api/personal-expense-contracts';
import { taxonomyTermSchema } from '@/shared/api/taxonomy-contracts';
import { ApiError } from '@/shared/api/errors';
import { loadAiStatus } from '../personal-import/ai-status';
/** The month as the page shows it, extended until it holds `expenseId` (a link from the analysis page to an older record). */
async function loadMonthThrough(spaceId: string, month: string, expenseId: string | undefined) {
  const read = async (query = '') => personalMonthSchema.parse(await authenticatedServerApi(`/spaces/${spaceId}/personal-expenses?month=${month}${query}`, { method: 'GET' }));
  const first = await read();
  let page = first;
  while (expenseId && page.next_cursor && !page.items.some(item => item.id === expenseId)) {
    const next = await read(`&cursor=${page.next_cursor}&limit=100`);
    // The month changed between the two reads: keep the consistent first page.
    if (next.view_version !== first.view_version) return first;
    page = { ...next, items: [...page.items, ...next.items] };
  }
  return !expenseId || page.items.some(item => item.id === expenseId) ? page : first;
}
export async function loadPersonalPage(params: { space?: string; month?: string; expense?: string }) {
  const spaces = financialSpaceSchema.array().parse(await authenticatedServerApi('/me/spaces', { method: 'GET' }));
  if (params.space && !z.string().uuid().safeParse(params.space).success) throw new ApiError(404, 'SPACE_NOT_FOUND');
  const selected = params.space ? spaces.find(space => space.id === params.space) : spaces.find(space => space.status === 'ACTIVE') ?? spaces[0];
  if (params.space && !selected) throw new ApiError(404, 'SPACE_NOT_FOUND');
  if (!selected) return { spaces, selected: null, monthData: null, terms: [], ai: null };
  if (selected.access !== 'PARTICIPANT' || selected.mode !== 'PERSONAL_EXPENSES') throw new ApiError(404, 'SPACE_NOT_FOUND');
  const parts = new Intl.DateTimeFormat('en', { timeZone: selected.timezone, year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const month = params.month ?? `${parts.find(p => p.type === 'year')!.value}-${parts.find(p => p.type === 'month')!.value}`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ApiError(400, 'EXPENSE_MONTH_INVALID');
  const localeParam = await taxonomyLocaleParam();
  const [monthData, categories, tags, ai] = await Promise.all([
    loadMonthThrough(selected.id, month, params.expense),
    authenticatedServerApi(`/me/taxonomy?kind=CATEGORY&include_inactive=true${localeParam}`, { method: 'GET' }),
    authenticatedServerApi(`/me/taxonomy?kind=TAG&include_inactive=true${localeParam}`, { method: 'GET' }),
    // Import P2.1: decides whether the expense dialog offers "use a sentence".
    selected.status === 'ACTIVE' ? loadAiStatus(selected.id) : null,
  ]);
  return { spaces, selected, monthData, terms: [...taxonomyTermSchema.array().parse(categories), ...taxonomyTermSchema.array().parse(tags)], ai };
}
export type PersonalPageData = Awaited<ReturnType<typeof loadPersonalPage>>;
