import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";

it("matches approved timing bytes and hashes each runtime motion sheet", () => {
  const root = "public/pixel-ui/v1/";
  const path = "motion/motion-timing.json";
  expect(readFileSync(root + path).equals(readFileSync(
    `../docs/design/assets/approved/page-visual-v1/${path}`,
  ))).toBe(true);
  for (const variant of Object.values(timing.variants)) {
    // Phase milestones promoted the celebration strips, so every motion sheet now ships.
    for (const { asset_id, sha256 } of Object.values(variant)) {
      const sheet = root + asset_id;
      expect(createHash("sha256").update(readFileSync(sheet)).digest("hex"), asset_id).toBe(sha256);
    }
  }
});
