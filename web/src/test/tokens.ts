/** A token with the given times, for tests of its life; `mark` makes it distinct. */
export function testToken(lifeSeconds: number, ageSeconds = 0, mark = "user"): string {
  const iat = Math.floor(Date.now() / 1000) - ageSeconds;
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

  return [part({ alg: "HS256" }), part({ sub: mark, iat, exp: iat + lifeSeconds }), "signature"].join(".");
}
