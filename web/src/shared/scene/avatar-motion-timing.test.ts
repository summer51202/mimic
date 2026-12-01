/* @vitest-environment node */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import { avatarClasses } from "@/shared/avatar/avatar-classes";

const review = "../docs/design/assets/reviews/2026-11-30-avatar-motion/g2";
const frames = JSON.parse(readFileSync(`${review}/frames.json`, "utf8")) as Record<string, {
  cell: [number, number];
  frameCount: number;
  featureStart: number;
  frames: { ms: number }[];
}>;
const cells = { desktop: { size: [128, 160], anchor: [64, 156] }, phone: { size: [104, 128], anchor: [52, 125] } } as const;
const variants = ["desktop", "phone"] as const;

describe("Phase Avatar motion data", () => {
  it.each(variants.flatMap((variant) => avatarClasses.map((avatarClass) => [avatarClass, variant] as const)))(
    "records %s (%s) with the approved sheet bytes and frames.json timing",
    (avatarClass, variant) => {
      const motion = timing.avatars[variant][avatarClass];
      const review_ = frames[`avatar-${avatarClass}-${variant}-sheet.png`];
      const bytes = readFileSync(`public/pixel-ui/v1/${motion.asset_id}`);
      expect(motion.asset_id).toBe(`motion/avatar-${avatarClass}-${variant}.png`);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(motion.sha256);
      expect(bytes.equals(readFileSync(`${review}/avatar-${avatarClass}-${variant}-sheet.png`))).toBe(true);
      expect(motion.frames).toBe(review_.frameCount);
      expect(motion.frame_ms).toEqual(review_.frames.map(({ ms }) => ms));
      expect(motion.feature_frames).toEqual(
        Array.from({ length: review_.frameCount - review_.featureStart }, (_, index) => review_.featureStart + index));
      expect(motion.reduced_motion_final).toBe("frame 0");
      const png = PNG.sync.read(bytes);
      expect([png.width, png.height]).toEqual([cells[variant].size[0] * motion.frames, cells[variant].size[1]]);
      expect(review_.cell).toEqual(cells[variant].size);
    },
  );

  it.each(variants)("puts every %s cell's feet on the ground, clear of the card, dialogue and fire", (variant) => {
    const scene = layout[variant];
    const [cardX, cardY, cardWidth, cardHeight] = scene.safeZones.card;
    const fire = scene.layers.find(({ id }) => id === "fire")!;
    for (const avatarClass of avatarClasses) {
      const slot = scene.avatarSlots[avatarClass];
      expect(slot).not.toHaveProperty("scale");
      expect([slot.width, slot.height]).toEqual(cells[variant].size);
      expect([slot.x + cells[variant].anchor[0], slot.y + cells[variant].anchor[1]]).toEqual(slot.ground);
      expect(slot.ground).toEqual(variant === "desktop" ? [390, 366] : [96, 366]);
      expect(slot.y).toBeGreaterThanOrEqual(cardY + cardHeight);
      expect(slot.x >= cardX + cardWidth || slot.y >= cardY + cardHeight).toBe(true);
      expect(slot.y + slot.height).toBeLessThanOrEqual(scene.safeZones.dialogue[1]);
      expect(slot.x + slot.width).toBeLessThanOrEqual(fire.x);
    }
  });
});
