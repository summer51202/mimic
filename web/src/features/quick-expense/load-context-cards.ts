import { appFetch } from '@/shared/api/app-fetch';
import { homeResponseSchema, type HomeCard } from '@/shared/api/home-contracts';

/** Reads one Home context's cards in the browser, through the existing `/home` BFF route (`{ data }`). */
export async function loadContextCards(groupId: string | null): Promise<HomeCard[]> {
  const path = groupId ? `/api/app/home?group_id=${encodeURIComponent(groupId)}` : '/api/app/home';
  const result = await appFetch<{ data: unknown }>(path, { method: 'GET' });
  return homeResponseSchema.parse(result.data).cards;
}
