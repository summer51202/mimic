import "server-only";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { issuedWithin } from "@/shared/auth/access-token";
import { authCookies } from "@/shared/auth/cookies";
import { isSessionOver } from "@/shared/auth/renew-session";
import { pagePathHeader, refreshPath } from "@/shared/auth/session-paths";

import { ApiError, ApiUnavailableError } from "./errors";
import { requestToApi } from "./server-api";

type ApiRequestOptions = Parameters<typeof requestToApi>[1];

/** A token this new that is refused anyway would be refused again: an error then, not a circle of redirects. */
const NEW_TOKEN_SECONDS = 3;

/**
 * A read for a page. The proxy has renewed the session already; if the API refuses the token all the same, the browser
 * is sent to renew it and comes back to the page, or goes to the login page.
 */

export async function authenticatedServerApi<T>(
  upstreamPath: string,
  options: ApiRequestOptions,
): Promise<T> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(authCookies.access)?.value;

  if (!accessToken) {
    if (cookieStore.get(authCookies.refresh)?.value) {
      throw new ApiUnavailableError();
    }

    throw new ApiError(401, "SESSION_REQUIRED");
  }

  const headerStore = await headers();
  const requestId = headerStore.get("x-request-id") ?? undefined;

  try {
    return await requestToApi<T>(upstreamPath, {
      ...options,
      accessToken,
      requestId,
    });
  } catch (error) {
    const pagePath = headerStore.get(pagePathHeader);

    if (isSessionOver(error) && pagePath && !issuedWithin(NEW_TOKEN_SECONDS, accessToken)) {
      redirect(refreshPath(pagePath));
    }

    throw error;
  }
}
