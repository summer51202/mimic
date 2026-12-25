import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { authCookies } from "@/shared/auth/cookies";
import { isJwtShaped } from "@/shared/auth/jwt-shape";
import { loginPath } from "@/shared/auth/session-paths";

export type AuthenticatedSession = {
  isAuthenticated: true;
  user: unknown | null;
};

const appReturnTo = "/app";

export async function requireSession(
  returnTo = appReturnTo,
): Promise<AuthenticatedSession> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(authCookies.access)?.value;

  if (accessToken && isJwtShaped(accessToken)) {
    return { isAuthenticated: true, user: null };
  }

  // The proxy renews an old session first. Only a refresh token left here means that the API could not be reached: the
  // session may still be good, so the page opens and says that it cannot be read now.
  if (cookieStore.get(authCookies.refresh)?.value) {
    return { isAuthenticated: true, user: null };
  }

  redirect(loginPath(returnTo));
}
