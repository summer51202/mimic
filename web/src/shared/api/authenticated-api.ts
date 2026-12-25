import "server-only";

import { authCookies } from "@/shared/auth/cookies";
import { readCookie } from "@/shared/auth/session";

import { ApiError, ApiUnavailableError } from "./errors";
import { requestToApi } from "./server-api";

type ApiRequestOptions = Parameters<typeof requestToApi>[1];

export async function authenticatedApi<T>(
  request: Request,
  upstreamPath: string,
  options: ApiRequestOptions,
): Promise<T> {
  const accessToken = readCookie(request, authCookies.access);

  if (!accessToken) {
    // The proxy could not renew the session because the API did not answer: not the end of the session.
    if (readCookie(request, authCookies.refresh)) {
      throw new ApiUnavailableError();
    }

    throw new ApiError(401, "SESSION_REQUIRED");
  }

  const requestId = request.headers.get("x-request-id") ?? undefined;

  return requestToApi<T>(upstreamPath, {
    ...options,
    accessToken,
    requestId,
  });
}
