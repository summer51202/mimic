import { NextResponse } from 'next/server';
import { forwardAppRoute } from '@/shared/api/app-route';

export function GET(request: Request): Promise<Response> {
  if (new URL(request.url).searchParams.size > 0) {
    return Promise.resolve(NextResponse.json({ error: { code: 'MILESTONE_QUERY_INVALID' } }, { status: 400 }));
  }
  return forwardAppRoute(request, '/me/milestones/pending', { body: 'none' });
}
