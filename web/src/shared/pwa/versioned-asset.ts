/** The address of a file whose content may change under the same name: other content, other address. */
export const versionedUrl = (path: string, sha256: string) => `${path}?v=${sha256.slice(0, 8)}`;

/** Null where the browser offers no hashing (a page over plain http). */
export async function sha256Of(bytes: ArrayBuffer): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * For a cache that never asks again. The server ignores `?v=`, so around a deployment an address can be answered with
 * the content of another version; such an answer is used once and not kept.
 */
export async function keepOnlyOwnVersion({ request, response }: { request: Request; response: Response }) {
  if (response.status !== 200) return null;
  const version = new URL(request.url).searchParams.get("v");
  if (!version) return response;
  return (await sha256Of(await response.clone().arrayBuffer()))?.startsWith(version) ? response : null;
}
