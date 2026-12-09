import { describe, expect, it } from "vitest";

import { formatMinorUnit, parseMinorUnit } from "./minor-unit";

describe("minor-unit finance helpers", () => {
  it("parses canonical signed integer minor-unit strings", () => {
    expect(parseMinorUnit("24680")).toBe(BigInt("24680"));
    expect(parseMinorUnit("-860")).toBe(BigInt("-860"));
  });

  it("rejects decimal, exponential, and noncanonical minor-unit strings", () => {
    expect(() => parseMinorUnit("1.25")).toThrow();
    expect(() => parseMinorUnit("1e3")).toThrow();
    expect(() => parseMinorUnit("001")).toThrow();
    expect(() => parseMinorUnit("-0")).toThrow();
  });

  it("formats TWD using fraction digits from Intl metadata", () => {
    expect(
      new Intl.NumberFormat("zh-TW", {
        currency: "TWD",
        style: "currency",
      }).resolvedOptions().maximumFractionDigits,
    ).toBe(2);
    expect(formatMinorUnit("24680", "TWD", "zh-TW")).toBe("$246.80");
    expect(formatMinorUnit("-860", "TWD", "zh-TW")).toBe("-$8.60");
  });

  it("formats currencies with fraction digits from Intl metadata", () => {
    expect(formatMinorUnit("1234", "USD", "en-US")).toBe("$12.34");
    expect(formatMinorUnit("-1234", "USD", "en-US")).toBe("-$12.34");
  });

  it("omits the decimal part for whole amounts and keeps every digit otherwise", () => {
    const cases: Array<[string, string, Record<string, string>]> = [
      ["300", "TWD", { "zh-TW": "$3", "en-US": "NT$3", "ja-JP": "NT$3" }],
      ["3334", "TWD", { "zh-TW": "$33.34", "en-US": "NT$33.34", "ja-JP": "NT$33.34" }],
      ["3330", "TWD", { "zh-TW": "$33.30", "en-US": "NT$33.30", "ja-JP": "NT$33.30" }],
      ["0", "TWD", { "zh-TW": "$0", "en-US": "NT$0", "ja-JP": "NT$0" }],
      ["-300", "TWD", { "zh-TW": "-$3", "en-US": "-NT$3", "ja-JP": "-NT$3" }],
      ["-3330", "TWD", { "zh-TW": "-$33.30", "en-US": "-NT$33.30", "ja-JP": "-NT$33.30" }],
      ["123456700", "TWD", { "zh-TW": "$1,234,567", "en-US": "NT$1,234,567", "ja-JP": "NT$1,234,567" }],
      ["1250", "JPY", { "zh-TW": "¥1,250", "en-US": "¥1,250", "ja-JP": "￥1,250" }],
    ];

    for (const [value, currency, expected] of cases) {
      for (const [locale, text] of Object.entries(expected)) {
        expect(formatMinorUnit(value, currency, locale), `${value} ${currency} ${locale}`).toBe(text);
      }
    }
  });

  it("keeps whole USD amounts without a decimal part", () => {
    expect(formatMinorUnit("1200", "USD", "en-US")).toBe("$12");
  });
});
