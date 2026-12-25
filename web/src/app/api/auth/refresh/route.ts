import { NextResponse } from "next/server";

import { isSessionOver, renewSession } from "@/shared/auth/renew-session";
import {
  authRouteErrorResponse,
  clearSessionCookies,
  csrfRejectedResponse,
  hasValidCsrf,
  readCookie,
  setTokenCookies,
} from "@/shared/auth/session";
import { authCookies } from "@/shared/auth/cookies";
import { loginPath } from "@/shared/auth/session-paths";
import { safeReturnTo } from "@/shared/navigation/safe-return-to";

const fallbackReturnTo = "/app";

export async function POST(request: Request): Promise<NextResponse> {
  if (!hasValidCsrf(request)) {
    return csrfRejectedResponse();
  }

  const refreshToken = readCookie(request, authCookies.refresh);

  if (!refreshToken) {
    const response = sessionRequiredResponse();

    clearSessionCookies(response);

    return response;
  }

  try {
    const payload = await renewSession(refreshToken);
    const response = NextResponse.json({ ok: true });

    // The CSRF token stays: other requests may be about to send the one they have just read.
    setTokenCookies(response, payload);

    return response;
  } catch (error) {
    if (!isSessionOver(error)) {
      return authRouteErrorResponse(error);
    }

    const response = sessionRequiredResponse();

    clearSessionCookies(response);

    return response;
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const refreshToken = readCookie(request, authCookies.refresh);

  if (!refreshToken) {
    return redirectToLogin(request);
  }

  try {
    const payload = await renewSession(refreshToken);
    const response = NextResponse.redirect(
      new URL(readReturnTo(request), request.url),
    );

    setTokenCookies(response, payload);

    return response;
  } catch (error) {
    const response = redirectToLogin(request);

    if (isSessionOver(error)) {
      clearSessionCookies(response);
    }

    return response;
  }
}

function sessionRequiredResponse(): NextResponse {
  return NextResponse.json(
    { error: { code: "SESSION_REQUIRED" } },
    { status: 401 },
  );
}

function redirectToLogin(request: Request): NextResponse {
  return NextResponse.redirect(
    new URL(loginPath(readReturnTo(request)), request.url),
  );
}

function readReturnTo(request: Request): string {
  const requestUrl = new URL(request.url);
  const returnTo = requestUrl.searchParams.get("returnTo");

  return safeReturnTo(returnTo, fallbackReturnTo);
}
