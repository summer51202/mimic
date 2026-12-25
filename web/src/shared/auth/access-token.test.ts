import { describe, expect, it } from "vitest";

import { testToken } from "@/test/tokens";

import { issuedWithin, needsRenewal } from "./access-token";

describe("the life of an access token", () => {
  it.each([
    ["missing", undefined, true],
    ["not a token", "not-a-jwt", true],
    ["without readable times", "aaa.bbb.ccc", false],
    ["new", testToken(900), false],
    ["with a minute left", testToken(900, 840), false],
    ["with 20 seconds left", testToken(900, 880), true],
    ["over", testToken(900, 901), true],
    ["short and half used", testToken(10, 5), false],
    ["short and used up", testToken(10, 10), true],
  ])("a token %s", (_name, token, renew) => {
    expect(needsRenewal(token)).toBe(renew);
  });

  it("knows a token that was issued just now", () => {
    expect([testToken(900), testToken(900, 60), "aaa.bbb.ccc"].map((token) => issuedWithin(3, token))).toEqual([true, false, false]);
  });
});
