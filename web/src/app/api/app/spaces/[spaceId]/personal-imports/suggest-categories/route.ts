import { AI_API_TIMEOUT_MS, forwardSpaceRoute } from '@/shared/api/financial-space-route';
type Context = { params: Promise<{ spaceId: string }> };
export async function POST(request: Request, context: Context) {
  return forwardSpaceRoute(request, '/spaces/:spaceId/personal-imports/suggest-categories', context.params, { timeoutMs: AI_API_TIMEOUT_MS });
}
