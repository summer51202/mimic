// Phase Avatar motion: copy the 16 approved G2 sheets into the approved set and record them.
//
//   node scripts/export-avatar-motion.mjs          writes the approved copies, manifest entries,
//                                                  the motion-timing `avatars` block and the Home avatar cells
//   node scripts/export-avatar-motion.mjs --check  only verifies that everything above is up to date
//
// Then `npm run assets:promote -- --phase-avatar-motion` and `-- --phase-2e1` copy them into web/public.
// Frame timings come from the review's frames.json; the sheets are copied byte for byte.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const review = "docs/design/assets/reviews/2026-11-30-avatar-motion/g2";
const approvedRoot = "docs/design/assets/approved/page-visual-v1";
const approved = join(root, approvedRoot);
const check = process.argv.includes("--check");

export const avatarMotionClasses = ["warrior", "mage", "ranger", "rogue", "physician", "bard", "alchemist", "cartographer"];
// Scene-pixel cell and the in-cell foot anchor (bottom four rows' centre, lowest opaque row): spec §3.1, G1 notes.
export const avatarMotionCells = {
  desktop: { width: 128, height: 160, anchor: [64, 156] },
  phone: { width: 104, height: 128, anchor: [52, 125] },
};

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const problems = [];

async function put(path, text) {
  const current = await readFile(path, "utf8").catch(() => null);
  if (current === text) return;
  if (check) problems.push(`out of date: ${path}`);
  else await writeFile(path, text);
}

const frames = JSON.parse(await readFile(join(root, review, "frames.json"), "utf8"));
const manifestPath = join(approved, "production-asset-manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const timingPath = join(approved, "motion/motion-timing.json");
const timing = JSON.parse(await readFile(timingPath, "utf8"));
const layoutPath = join(approved, "scenes/home/layout.json");
const layout = JSON.parse(await readFile(layoutPath, "utf8"));

const avatars = { desktop: {}, phone: {} };
const entries = [];
await mkdir(join(approved, "avatar-motion"), { recursive: true });
for (const variant of ["desktop", "phone"]) {
  const cell = avatarMotionCells[variant];
  const scene = layout[variant];
  const [groundX, groundY] = scene.avatarSlots.warrior.ground;
  const slots = {};
  for (const avatarClass of avatarMotionClasses) {
    const name = `avatar-${avatarClass}-${variant}-sheet.png`;
    const meta = frames[name];
    if (!meta) throw new Error(`frames.json has no ${name}`);
    const source = join(root, review, name);
    const bytes = await readFile(source);
    const png = PNG.sync.read(bytes);
    const count = meta.frames.length;
    if (meta.frameCount !== count || meta.cell[0] !== cell.width || meta.cell[1] !== cell.height
      || png.width !== cell.width * count || png.height !== cell.height) {
      throw new Error(`${name}: sheet size does not match frames.json`);
    }
    const hash = sha256(bytes);
    const approvedPath = `avatar-motion/${name}`;
    const target = join(approved, approvedPath);
    const existing = await readFile(target).catch(() => null);
    if (!existing || sha256(existing) !== hash) {
      if (check) problems.push(`out of date: ${approvedPath}`);
      else await copyFile(source, target);
    }
    const assetId = `motion/avatar-${avatarClass}-${variant}.png`;
    avatars[variant][avatarClass] = {
      asset_id: assetId,
      sha256: hash,
      frames: count,
      frame_ms: meta.frames.map(({ ms }) => ms),
      feature_frames: Array.from({ length: count - meta.featureStart }, (_, index) => meta.featureStart + index),
      reduced_motion_final: "frame 0",
    };
    slots[avatarClass] = {
      asset_id: assetId,
      x: groundX - cell.anchor[0],
      y: groundY - cell.anchor[1],
      width: cell.width,
      height: cell.height,
      ground: [groundX, groundY],
      depth: scene.avatarSlots[avatarClass].depth,
    };
    entries.push({
      path: approvedPath,
      sources: [{ path: `${review}/${name}`, sha256: hash }],
      export_method: "copy",
      sha256: hash,
      width: png.width,
      height: png.height,
      frames: count,
      frame_width: cell.width,
      frame_height: cell.height,
      alpha: true,
      css_size: `${cell.width} × ${cell.height} logical px per frame`,
      consumer: "Home chosen-class avatar",
      loading: "Load only the chosen class's sheet for the active scene variant.",
      accessibility: "Decorative and aria-hidden; never steals focus.",
      fallback: "Keep the reserved avatar cell empty; the live member name and class stay in Settings.",
      reduced_motion: "Hold frame 0.",
      runtime_target: null,
      disposition: null,
    });
  }
  // Same check as the spec §3.1 / §8: the cell stays clear of the card, dialogue and fire.
  const [cx, cy, cw, ch] = scene.safeZones.card;
  const [, dialogueY] = scene.safeZones.dialogue;
  const fire = scene.layers.find(({ id }) => id === "fire");
  for (const [avatarClass, slot] of Object.entries(slots)) {
    const clear = slot.y >= cy + ch && slot.y + slot.height <= dialogueY && slot.x + slot.width <= fire.x
      && (slot.x >= cx + cw || slot.y >= cy + ch) && slot.x >= 0;
    if (!clear) throw new Error(`${variant} ${avatarClass}: cell ${JSON.stringify(slot)} touches a safe zone`);
  }
  scene.avatarSlots = slots;
}

timing.avatars = avatars;
await put(timingPath, json(timing));
await put(layoutPath, json(layout));

const timingHash = sha256(await readFile(timingPath));
const layoutHash = sha256(await readFile(layoutPath));
for (const entry of entries) {
  const index = manifest.assets.findIndex(({ path }) => path === entry.path);
  if (index === -1) manifest.assets.push(entry);
  else manifest.assets[index] = {
    ...entry,
    runtime_target: manifest.assets[index].runtime_target,
    disposition: manifest.assets[index].disposition,
  };
}
// The review frames.json is not listed as a source: it is a text file whose checkout bytes depend on the
// platform's line endings. avatar-motion-timing.test.ts checks frame_ms against it instead.
for (const [path, hash] of [["motion/motion-timing.json", timingHash], ["scenes/home/layout.json", layoutHash]]) {
  if (check) continue;
  const entry = manifest.assets.find((asset) => asset.path === path);
  entry.sha256 = hash;
  entry.sources = entry.sources.filter((source) => source.path !== `${review}/frames.json`);
}
if (check) {
  for (const [path, hash] of [["motion/motion-timing.json", timingHash], ["scenes/home/layout.json", layoutHash]]) {
    if (manifest.assets.find((asset) => asset.path === path).sha256 !== hash) problems.push(`manifest sha256: ${path}`);
  }
}
await put(manifestPath, json(manifest));

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${check ? "Checked" : "Exported"} ${entries.length} avatar motion sheets (${approvedRoot}/avatar-motion).`);
