import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import ja from "@/i18n/messages/ja.json";
import zh from "@/i18n/messages/zh-TW.json";
import manifest from "./manifest";

const intl = vi.hoisted(() => ({ locale: "zh-TW" as "zh-TW" | "en" | "ja" }));
const messages = { "zh-TW": zh, en, ja };
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getLocale: async () => intl.locale,
    getTranslations: async () => createTranslator({ locale: intl.locale, messages: messages[intl.locale] }),
  };
});

describe("manifest", () => {
  it("describes mimic as an installable standalone app", async () => {
    const appManifest = await manifest();

    expect(appManifest.name).toBe("mimic");
    expect(appManifest.short_name).toBe("mimic");
    expect(appManifest.display).toBe("standalone");
    expect(appManifest.icons).toEqual(["any", "maskable"].flatMap((purpose) =>
      [192, 512].map((size) => ({
        src: `/pixel-ui/v1/icons/install-warm/icon${purpose === "maskable" ? "-maskable" : ""}-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ));
  });
});

describe("manifest shortcuts", () => {
  it.each(["zh-TW", "en", "ja"] as const)("offers one sentence shortcut in %s", async (locale) => {
    intl.locale = locale;
    const { shortcuts } = await manifest();

    expect(shortcuts).toEqual([{
      name: messages[locale].pwa.shortcutText,
      url: "/api/shortcuts/text-entry",
      icons: [{ src: "/pixel-ui/v1/icons/install-warm/icon-192.png", sizes: "192x192", type: "image/png" }],
    }]);
  });
});
