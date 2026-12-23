import { appFetch } from '@/shared/api/app-fetch';
import { importTextSchema } from '@/shared/api/personal-import-contracts';

/** Sends one sentence to the AI (counts one use unless the request id was answered already). Reads only; nothing is recorded. */
export async function requestTextRows(spaceId: string, body: { request_id: string; text: string; locale: string }) {
  const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${spaceId}/personal-imports/parse-text`, { method: 'POST', body: JSON.stringify(body) });
  return importTextSchema.parse(response.data);
}
