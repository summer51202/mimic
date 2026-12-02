import 'server-only';
import { z } from 'zod';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { ApiError } from '@/shared/api/errors';
import { milestonePageSchema } from '@/shared/api/milestone-contracts';

export async function loadMilestonePage() {
  return milestonePageSchema.parse(await authenticatedServerApi('/me/milestones', { method: 'GET' }));
}

const timezoneSchema = z.object({ timezone: z.string().min(1).max(100) });

/** Dates in the log follow the user's profile timezone; a failed read falls back to UTC. */
export async function loadLogTimezone(): Promise<string> {
  try {
    return timezoneSchema.parse(await authenticatedServerApi('/me', { method: 'GET' })).timezone;
  } catch (error) {
    if (error instanceof ApiError || error instanceof z.ZodError) return 'UTC';
    throw error;
  }
}
