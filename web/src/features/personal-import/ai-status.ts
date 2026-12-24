import 'server-only';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { ApiError } from '@/shared/api/errors';
import { aiStatusSchema, type AiStatus } from '@/shared/api/personal-import-contracts';

/** Import P2: whether AI is on and today's count. Pages must keep working without it, so a failure means "off". */
export async function loadAiStatus(spaceId: string, area: 'personal-imports' | 'shared-expenses' = 'personal-imports'): Promise<AiStatus> {
  try { return aiStatusSchema.parse(await authenticatedServerApi(`/spaces/${spaceId}/${area}/ai-status`, { method: 'GET' })); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    return { available: false, used: 0, limit: 20 };
  }
}
