import 'server-only';
import { z } from 'zod';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { taxonomyLocaleParam } from '@/shared/i18n/taxonomy-locale';
import { financialSpaceSchema } from '@/shared/api/financial-space-contracts';
import { taxonomyTermSchema } from '@/shared/api/taxonomy-contracts';
import { aiStatusSchema, type AiStatus } from '@/shared/api/personal-import-contracts';
import { ApiError } from '@/shared/api/errors';

/** Import P1: the chest to import into (`?space=`, required) and the active categories and tags to choose from. */
export async function loadImportPage(params: { space?: string; mode?: string }) {
  if (!params.space || !z.string().uuid().safeParse(params.space).success) throw new ApiError(404, 'SPACE_NOT_FOUND');
  const spaces = financialSpaceSchema.array().parse(await authenticatedServerApi('/me/spaces', { method: 'GET' }));
  const space = spaces.find(item => item.id === params.space);
  if (!space || space.access !== 'PARTICIPANT' || space.mode !== 'PERSONAL_EXPENSES') throw new ApiError(404, 'SPACE_NOT_FOUND');
  const localeParam = await taxonomyLocaleParam();
  const [categories, tags, ai] = await Promise.all([
    authenticatedServerApi(`/me/taxonomy?kind=CATEGORY${localeParam}`, { method: 'GET' }),
    authenticatedServerApi(`/me/taxonomy?kind=TAG${localeParam}`, { method: 'GET' }),
    loadAiStatus(space.id),
  ]);
  return { space, categories: taxonomyTermSchema.array().parse(categories), tags: taxonomyTermSchema.array().parse(tags), ai, mode: params.mode === 'text' ? 'text' as const : null };
}

/** Import P2: whether AI is on and today's count. CSV import must keep working without it, so a failure means "off". */
async function loadAiStatus(spaceId: string): Promise<AiStatus> {
  try { return aiStatusSchema.parse(await authenticatedServerApi(`/spaces/${spaceId}/personal-imports/ai-status`, { method: 'GET' })); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    return { available: false, used: 0, limit: 20 };
  }
}
export type ImportPageData = Awaited<ReturnType<typeof loadImportPage>>;
