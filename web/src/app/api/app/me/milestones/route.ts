import { NextResponse } from 'next/server';
import { z } from 'zod';
import { forwardAppRoute } from '@/shared/api/app-route';

const cursorSchema = z.string().uuid();

/** Adventure log pages; only `cursor` is accepted. */
export function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const cursor = url.searchParams.get('cursor');
  if ([...url.searchParams.keys()].some((key) => key !== 'cursor') || url.searchParams.getAll('cursor').length > 1
    || (cursor !== null && !cursorSchema.safeParse(cursor).success)) {
    return Promise.resolve(NextResponse.json({ error: { code: 'MILESTONE_CURSOR_INVALID' } }, { status: 400 }));
  }
  return forwardAppRoute(request, cursor ? `/me/milestones?cursor=${encodeURIComponent(cursor)}` : '/me/milestones', { body: 'none' });
}
