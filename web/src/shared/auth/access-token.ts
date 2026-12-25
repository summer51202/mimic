import { isJwtShaped } from "./jwt-shape";

/** Renewed this long before the end, so that a token does not run out on its way to the API. */
const RENEW_BEFORE_SECONDS = 30;

/** The times inside a token. Only the API can tell whether the token is genuine; null when they cannot be read. */
function readTimes(token: string): { issued: number; expires: number } | null {
  try {
    const payload: unknown = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    const { iat, exp } = payload as { iat?: unknown; exp?: unknown };

    return typeof iat === "number" && typeof exp === "number" ? { issued: iat, expires: exp } : null;
  } catch {
    return null;
  }
}

/** Whether a request needs a new access token first. A token without readable times is left for the API to judge. */
export function needsRenewal(token: string | undefined, now = Date.now()): boolean {
  if (!token || !isJwtShaped(token)) {
    return true;
  }

  const times = readTimes(token);

  // A tenth of the token's life at most: the short tokens of the tests are used for most of theirs.
  return times !== null
    && times.expires - now / 1000 <= Math.min(RENEW_BEFORE_SECONDS, (times.expires - times.issued) / 10);
}

export function issuedWithin(seconds: number, token: string, now = Date.now()): boolean {
  const times = readTimes(token);

  return times !== null && now / 1000 - times.issued < seconds;
}
