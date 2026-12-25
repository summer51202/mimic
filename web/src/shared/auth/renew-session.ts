import "server-only";

import { ApiError } from "@/shared/api/errors";
import { postToApi } from "@/shared/api/server-api";

import { needsRenewal } from "./access-token";
import type { AuthPayload } from "./session";

/** Requests that left the browser before the new cookies arrived still carry the old refresh token. */
const KEEP_MS = 10_000;

interface Renewal {
  answer: Promise<AuthPayload>;
  renewed?: AuthPayload;
}

// The proxy and the route handlers are separate bundles in one process, so the list is kept outside the module.
const shared = globalThis as typeof globalThis & { __mimicRenewals?: Map<string, Renewal> };
const renewals = (shared.__mimicRenewals ??= new Map<string, Renewal>());

/**
 * New tokens for a refresh token. Requests with the same refresh token share one call to the API, at the same time or
 * shortly after each other. Rejects with the API's error; `isSessionOver` tells an ended session from a failure.
 */
export function renewSession(refreshToken: string): Promise<AuthPayload> {
  const known = renewals.get(refreshToken);

  if (known && (!known.renewed || !needsRenewal(known.renewed.access_token))) {
    return known.answer;
  }

  const renewal: Renewal = {
    answer: postToApi<AuthPayload>("/auth/refresh", { refresh_token: refreshToken }),
  };
  const forget = () => {
    if (renewals.get(refreshToken) === renewal) {
      renewals.delete(refreshToken);
    }
  };

  renewals.set(refreshToken, renewal);
  renewal.answer.then((payload) => {
    renewal.renewed = payload;
    setTimeout(forget, KEEP_MS).unref?.();
  }, forget);

  return renewal.answer;
}

export function isSessionOver(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
