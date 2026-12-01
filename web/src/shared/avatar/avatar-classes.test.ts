/* @vitest-environment node */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import { avatarClassFieldSchema, avatarClasses } from "./avatar-classes";

describe("avatar classes", () => {
  it("stands every class's motion cell on the approved Home ground", () => {
    for (const variant of ["desktop", "phone"] as const) {
      expect(Object.keys(layout[variant].avatarSlots).sort()).toEqual([...avatarClasses].sort());
      for (const avatarClass of avatarClasses) {
        expect(layout[variant].avatarSlots[avatarClass].asset_id).toBe(`motion/avatar-${avatarClass}-${variant}.png`);
      }
    }
  });

  it.each(avatarClasses)("keeps the promoted %s full-body master and portrait", async (avatarClass) => {
    const directory = path.resolve("public/pixel-ui/v1/avatars");
    const png = PNG.sync.read(await readFile(path.join(directory, `${avatarClass}-full.png`)));
    expect([png.width, png.height]).toEqual([192, 192]);
    const portrait = PNG.sync.read(await readFile(path.join(directory, `${avatarClass}-portrait.png`)));
    expect([portrait.width, portrait.height]).toEqual([96, 96]);
  });

  it("requires the field and reads unknown classes as not chosen", () => {
    expect(() => avatarClassFieldSchema.parse(undefined)).toThrow();
    expect(avatarClassFieldSchema.parse(null)).toBeNull();
    expect(avatarClassFieldSchema.parse("bard")).toBe("bard");
    expect(avatarClassFieldSchema.parse("knight")).toBeNull();
  });
});
