import { NextResponse } from "next/server";

import { authCookies } from "@/shared/auth/cookies";
import { generateCsrfToken } from "@/shared/auth/csrf";
import { readCookie, setCsrfCookie } from "@/shared/auth/session";

const issuedToken = /^[A-Za-z0-9_-]{43}$/;

/** A token that is in use stays, so that requests at the same time do not make each other's token invalid. */
export function GET(request: Request): NextResponse {
  const current = readCookie(request, authCookies.csrf);
  const token = current && issuedToken.test(current) ? current : generateCsrfToken();
  const response = NextResponse.json({ token });

  setCsrfCookie(response, token);

  return response;
}
