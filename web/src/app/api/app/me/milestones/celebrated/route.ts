import { forwardAppRoute } from '@/shared/api/app-route';

/** Marks the signed-in user's own milestones as celebrated (CSRF-checked by forwardAppRoute). */
export function POST(request: Request): Promise<Response> {
  return forwardAppRoute(request, '/me/milestones/celebrated', { body: 'json' });
}
