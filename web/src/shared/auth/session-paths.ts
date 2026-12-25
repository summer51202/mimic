/** Set by the proxy for the server components of `/app`, which cannot see their own address. */
export const pagePathHeader = "x-mimic-page-path";

export function loginPath(returnTo: string): string {
  return `/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export function refreshPath(returnTo: string): string {
  return `/api/auth/refresh?returnTo=${encodeURIComponent(returnTo)}`;
}
