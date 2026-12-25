import { type NextRequest, NextResponse } from "next/server";

import { needsRenewal } from "@/shared/auth/access-token";
import { authCookies, clearCookieOptions } from "@/shared/auth/cookies";
import { isSessionOver, renewSession } from "@/shared/auth/renew-session";
import { setTokenCookies } from "@/shared/auth/session";
import { loginPath, pagePathHeader } from "@/shared/auth/session-paths";

/**
 * Fix round 7: renews an access token that has run out before anything reads it. The `/app` layout cannot do this: a
 * link inside the app keeps the layout and asks for the new page only, and a server component cannot set cookies.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const isPage = !pathname.startsWith("/api/");
  const refreshToken = request.cookies.get(authCookies.refresh)?.value;

  if (isPage) {
    request.headers.set(pagePathHeader, `${pathname}${search}`);
  }

  if (!needsRenewal(request.cookies.get(authCookies.access)?.value)) {
    return forward(request);
  }

  // From here on nobody gets to see the old token.
  request.cookies.delete(authCookies.access);

  if (!refreshToken) {
    return isPage ? toLogin(request) : forward(request);
  }

  try {
    const payload = await renewSession(refreshToken);

    request.cookies.set(authCookies.access, payload.access_token);
    request.cookies.set(authCookies.refresh, payload.refresh_token);

    const response = forward(request);

    // The CSRF token stays: a form may be about to send the one it has just read.
    setTokenCookies(response, payload);

    return response;
  } catch (error) {
    if (!isSessionOver(error)) {
      // The API cannot be reached. The refresh cookie without an access cookie tells the reads so.
      return forward(request);
    }

    request.cookies.delete(authCookies.refresh);

    const response = isPage ? toLogin(request) : forward(request);

    response.cookies.set(authCookies.access, "", clearCookieOptions());
    response.cookies.set(authCookies.refresh, "", clearCookieOptions());

    return response;
  }
}

export const config = {
  matcher: ["/app/:path*", "/api/app/:path*", "/api/locale", "/api/shortcuts/:path*"],
};

function forward(request: NextRequest): NextResponse {
  return NextResponse.next({ request: { headers: request.headers } });
}

function toLogin(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;

  return NextResponse.redirect(new URL(loginPath(`${pathname}${search}`), request.nextUrl));
}
