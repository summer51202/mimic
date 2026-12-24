import 'server-only';
import { z } from 'zod';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { taxonomyLocaleParam } from '@/shared/i18n/taxonomy-locale';
import { financialSpaceSchema } from '@/shared/api/financial-space-contracts';
import { groupDetailSchema, memberSchema } from '@/shared/api/domain-contracts';
import { ApiError } from '@/shared/api/errors';
import {
  sharedBatchPageSchema,
  sharedExpensePageSchema,
  sharedParticipantSchema,
  sharedSummarySchema,
} from '@/shared/api/shared-finance-contracts';
import { taxonomyPickerSchema } from '@/shared/api/taxonomy-contracts';
import { taxonomyTermSchema } from '@/shared/api/taxonomy-contracts';

import { loadAiStatus } from '../personal-import/ai-status';
import { loadSharedCorrections } from './load-shared-corrections';

const uuid = z.string().uuid();

export async function listGroupSharedSpaces(groupId: string) {
  if (!uuid.safeParse(groupId).success) throw new ApiError(404, 'GROUP_NOT_FOUND');
  const raw = await authenticatedServerApi(`/groups/${groupId}/spaces`, { method: 'GET' });
  return financialSpaceSchema.array().parse(raw).filter(space => space.mode === 'SHARED_EXPENSES');
}

/** The list as the page shows it, extended until it holds `expenseId` (a link from the analysis page to an older expense). */
async function loadExpensesThrough(spaceId: string, expenseId: string | undefined) {
  const read = async (query = '') => sharedExpensePageSchema.parse(await authenticatedServerApi(`/spaces/${spaceId}/shared-expenses${query}`, { method: 'GET' }));
  const first = await read();
  let page = first;
  while (expenseId && page.next_cursor && !page.items.some(item => item.id === expenseId)) {
    const next = await read(`?cursor=${page.next_cursor}&limit=100`);
    // The chest changed between the two reads: keep the consistent first page.
    if (next.space_version !== first.space_version) return first;
    page = { ...next, items: [...page.items, ...next.items] };
  }
  return !expenseId || page.items.some(item => item.id === expenseId) ? page : first;
}

export async function loadSharedWorkspace(spaceId: string, expenseId?: string) {
  if (!uuid.safeParse(spaceId).success) throw new ApiError(404, 'SPACE_NOT_FOUND');
  const rawSpace = await authenticatedServerApi(`/spaces/${spaceId}`, { method: 'GET' });
  const space = financialSpaceSchema.parse(rawSpace);
  if (space.access !== 'PARTICIPANT' || space.mode !== 'SHARED_EXPENSES' || !space.group_id) {
    throw new ApiError(404, 'SPACE_NOT_FOUND');
  }
  const groupId = space.group_id;
  const localeParam = await taxonomyLocaleParam();
  const [participants, group, members, categories, tags, expenses, summary, batches, corrections, personalSpaces, personalTags, ai] = await Promise.all([
    authenticatedServerApi(`/spaces/${spaceId}/participants`, { method: 'GET' }),
    authenticatedServerApi(`/groups/${groupId}`, { method: 'GET' }),
    authenticatedServerApi(`/groups/${groupId}/members`, { method: 'GET' }),
    authenticatedServerApi(`/spaces/${spaceId}/taxonomy?kind=CATEGORY&include_inactive=true${localeParam}`, { method: 'GET' }),
    authenticatedServerApi(`/spaces/${spaceId}/taxonomy?kind=TAG&include_inactive=true${localeParam}`, { method: 'GET' }),
    loadExpensesThrough(spaceId, expenseId),
    authenticatedServerApi(`/spaces/${spaceId}/shared-expenses/summary`, { method: 'GET' }),
    authenticatedServerApi(`/spaces/${spaceId}/shared-settlements`, { method: 'GET' }),
    loadSharedCorrections(suffix => authenticatedServerApi(`/spaces/${spaceId}/shared-corrections${suffix}`, { method: 'GET' })),
    authenticatedServerApi('/me/spaces', { method: 'GET' }),
    authenticatedServerApi(`/me/taxonomy?kind=TAG&include_inactive=true${localeParam}`, { method: 'GET' }),
    // Decides whether the expense dialog offers "use a sentence".
    space.status === 'ACTIVE' ? loadAiStatus(spaceId, 'shared-expenses') : null,
  ]);
  const categoryPicker = taxonomyPickerSchema.parse(categories);
  const tagPicker = taxonomyPickerSchema.parse(tags);
  return {
    space,
    participants: sharedParticipantSchema.array().parse(participants),
    group: groupDetailSchema.parse(group),
    members: memberSchema.array().parse(members),
    terms: [...categoryPicker.terms, ...tagPicker.terms],
    expenses,
    summary: sharedSummarySchema.parse(summary),
    batches: sharedBatchPageSchema.parse(batches),
    corrections,
    personalSpaces: financialSpaceSchema.array().parse(personalSpaces).flatMap(item => item.access === 'PARTICIPANT'
      && item.mode === 'PERSONAL_EXPENSES' && item.status === 'ACTIVE' && item.currency === space.currency ? [item] : []),
    personalTags: taxonomyTermSchema.array().parse(personalTags),
    ai,
  };
}

export type SharedWorkspaceData = Awaited<ReturnType<typeof loadSharedWorkspace>>;
