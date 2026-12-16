import { forwardSpaceRoute } from '@/shared/api/financial-space-route';
type Context = { params: Promise<{ spaceId: string }> };
export async function POST(request: Request, context: Context) {
  return forwardSpaceRoute(request, '/spaces/:spaceId/personal-imports/preview', context.params);
}
