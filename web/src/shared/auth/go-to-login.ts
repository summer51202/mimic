"use client";

import { loginPath } from "./session-paths";

/** The session is over: to the login page, which leads back here. What was being written stays in its draft. */
export function goToLogin(): void {
  const { pathname, search } = window.location;

  window.location.assign(loginPath(`${pathname}${search}`));
}
