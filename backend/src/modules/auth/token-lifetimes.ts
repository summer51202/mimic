/**
 * Fix round 7: tests of an expired session cannot wait 15 minutes. The two variables shorten a token's life, in seconds;
 * production ignores them, and so does any other value than a whole number above zero.
 */
export type TokenLifetimeName = 'MIMIC_TEST_ACCESS_TOKEN_SECONDS' | 'MIMIC_TEST_REFRESH_TOKEN_SECONDS';

export function tokenLifetime(name: TokenLifetimeName, standard: '15m' | '30d'): number | '15m' | '30d' {
  const value = process.env[name]?.trim();
  if (process.env.NODE_ENV === 'production' || !value || !/^[1-9]\d{0,6}$/.test(value)) return standard;
  return Number(value);
}
