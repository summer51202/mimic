import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";

import manifest from "../../../../docs/design/assets/approved/page-visual-v1/production-asset-manifest.json";
import homeLayout from "../../../../docs/design/assets/approved/page-visual-v1/scenes/home/layout.json";
import { landingScene } from "./landing-scene";

const pngSignature = "89504e470d0a1a0a";

const assets = [["mimiku-hero.png", 1672, 941]] as const;

it("ships exactly the approved Phase 2A–2F, Guild, Avatar, Avatar motion, Mimiku states, milestones, analysis, buddy and Avatar walk consumers with their SHA-256 values", async () => {
  const runtime = "web/public/pixel-ui/v1";
  const directory = path.resolve(process.cwd(), "../", runtime);
  const expected = new Set([
    "frames/frame-dialogue.png",
    ...Object.values(landingScene).flatMap(({ architecture, layers }) =>
      [architecture, ...layers].map(({ asset_id }) => asset_id),
    ),
  ]);
  expect(expected.size).toBe(28);
  const phase2b = new Set(Object.entries(landingScene).flatMap(([variant, scene]) => [
    `motion/campfire-${variant}.png`,
    ...scene.layers.flatMap((layer) => "variants" in layer && layer.variants
      ? Object.values(layer.variants).map(({ asset_id }) => asset_id).filter((asset) => !expected.has(asset))
      : []),
  ]));
  expect(phase2b.size).toBe(18);
  const phase2c = Object.entries(homeLayout).flatMap(([variant, scene]) => [
    scene.architecture.asset_id,
    ...scene.layers.map(({ asset_id }) => asset_id).filter((asset) => !expected.has(asset)),
    `motion/mimiku-idle-${variant}.png`,
  ]);
  expect(phase2c).toHaveLength(8);
  const home = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2c");
  expect(home.map(({ path }) => path).sort()).toEqual(phase2c.sort());
  const added = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2b");
  expect(added.map(({ path }) => path).sort()).toEqual([...phase2b].sort());
  const promoted = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2a");
  expect(promoted.map(({ path }) => path).sort()).toEqual([...expected].sort());
  const phase2d = [
    ...["nav-home", "nav-adventure-log", "nav-guild", "nav-tasks", "nav-settings", "action-record-expense"]
      .map((name) => `icons/ui/${name}.png`),
  ];
  const icons = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2d");
  expect(icons.map(({ path }) => path).sort()).toEqual(phase2d.sort());
  const installNames = ["favicon-16", "favicon-32", "icon-192", "icon-512", "icon-maskable-192", "icon-maskable-512"];
  const phase2e = installNames.map((name) => `icons/install-warm/${name}.png`);
  const warm = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2e");
  expect(warm.map(({ path }) => path).sort()).toEqual(phase2e.sort());
  for (const name of installNames) {
    const original = manifest.assets.find(({ path }) => path === `icons/install/${name}.png`);
    expect(original).toMatchObject({ disposition: "superseded-phase-2e", runtime_target: null });
    expect(warm.find(({ path }) => path === `icons/install-warm/${name}.png`)?.sources).toEqual([{
      path: `docs/design/assets/approved/page-visual-v1/icons/install/${name}.png`,
      sha256: original?.sha256,
    }]);
  }
  const phase2e1 = [
    "frames/frames.json",
    "motion/motion-timing.json",
    "scenes/home/layout.json",
    "scenes/landing/layout.json",
  ];
  const configs = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2e1");
  expect(configs.map(({ path }) => path).sort()).toEqual(phase2e1);
  const phase2f = [
    "frames/frame-notebook.png",
    ...["event-expense", "event-contribution", "event-reimbursement", "event-shortfall",
      "status-lock", "status-offline", "mode-personal", "mode-shared", "mode-pooled"]
      .map((name) => `icons/ui/${name}.png`),
    ...["desktop", "phone"].map((variant) => `motion/mimiku-record-ledger-inkline-${variant}.png`),
  ];
  const notebook = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-2f");
  expect(notebook.map(({ path }) => path).sort()).toEqual(phase2f.sort());
  const phaseGuild = [
    "frames/frame-wood.png",
    ...["event-correction", "event-return", "event-settlement"].map((name) => `icons/ui/${name}.png`),
  ];
  const guild = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-guild");
  expect(guild.map(({ path }) => path).sort()).toEqual(phaseGuild.sort());
  const avatarNames = ["warrior", "mage", "ranger", "rogue", "alchemist", "bard", "cartographer", "physician"];
  const phaseAvatar = avatarNames.map((name) => `avatars/${name}-portrait.png`);
  const avatars = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-avatar");
  expect(avatars.map(({ path }) => path).sort()).toEqual(phaseAvatar.sort());
  for (const asset of avatars) expect(asset.consumer).toBe("Class picker and party roster");
  // UX track 3: the no-class portrait (review 2026-12-07-avatar-placeholder, Ed chose candidate C).
  const placeholderAvatar = "avatars/placeholder-portrait.png";
  const placeholder = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-avatar-placeholder");
  expect(placeholder.map(({ path }) => path)).toEqual([placeholderAvatar]);
  expect(placeholder[0]).toMatchObject({ width: 96, height: 96, frames: 1, alpha: true, runtime_target: `${runtime}/${placeholderAvatar}` });
  expect(placeholder[0].sources).toEqual([{ path: "docs/design/assets/reviews/2026-12-07-avatar-placeholder/candidate-c.png", sha256: placeholder[0].sha256 }]);
  expect(createHash("sha256").update(await readFile(path.join(directory, placeholderAvatar))).digest("hex")).toBe(placeholder[0].sha256);
  // The 192 masters stay approved as source art; nothing serves them since Home uses the motion sheets.
  const retiredFull = manifest.assets.filter(({ disposition }) => disposition === "retired-phase-mimiku-states");
  expect(retiredFull.map(({ path }) => path).sort()).toEqual(avatarNames.map((name) => `avatars/${name}-full.png`).sort());
  for (const asset of retiredFull) expect(asset.runtime_target).toBeNull();
  const avatarMotion = ["desktop", "phone"].flatMap((variant) =>
    ["warrior", "mage", "ranger", "rogue", "alchemist", "bard", "cartographer", "physician"]
      .map((name) => `avatar-${name}-${variant}`));
  const motion = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-avatar-motion");
  expect(motion.map(({ path }) => path).sort()).toEqual(avatarMotion.map((name) => `avatar-motion/${name}-sheet.png`).sort());
  for (const asset of motion) {
    const served = asset.path.replace(/^avatar-motion\/(.*)-sheet\.png$/, "motion/$1.png");
    expect(asset.runtime_target).toBe(`${runtime}/${served}`);
    const bytes = await readFile(path.join(directory, served));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset.sha256);
    expect(asset.sources).toEqual([{ path: `docs/design/assets/reviews/2026-11-30-avatar-motion/g2/${asset.path.slice(14)}`, sha256: asset.sha256 }]);
  }
  const mimikuStates = ["serious", "reminder", "concerned", "working"].flatMap((state) =>
    ["desktop", "phone"].map((variant) => `${state}-${variant}`));
  const states = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-mimiku-states");
  expect(states.map(({ path }) => path).sort()).toEqual(mimikuStates.map((name) => `mimiku-native/mimiku-${name}.png`).sort());
  for (const asset of states) {
    const served = asset.path.replace(/^mimiku-native\/mimiku-(.*)\.png$/, "mimiku/state-$1.png");
    expect(asset.runtime_target).toBe(`${runtime}/${served}`);
    const bytes = await readFile(path.join(directory, served));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset.sha256);
    expect(asset.sources).toEqual([{ path: `docs/design/assets/reviews/2026-11-30-mimiku-states/${asset.path.slice(14)}`, sha256: asset.sha256 }]);
  }
  // Phase milestones: three approved icons (served under icons/ui/) and the Mimiku adventure-complete strips.
  const milestoneIcons = ["settlement-round", "fund-archived", "quest-board-cleared"].map((name) => `milestone-${name}`);
  const celebrationStrips = ["desktop", "phone"].map((variant) => `motion/mimiku-adventure-complete-${variant}.png`);
  const milestones = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-milestones");
  expect(milestones.map(({ path }) => path).sort()).toEqual([
    ...milestoneIcons.map((name) => `milestone-icons/${name}.png`), ...celebrationStrips,
  ].sort());
  const milestoneSources = {
    "milestone-settlement-round": "milestone-settlement-round-c-v2a.png",
    "milestone-fund-archived": "milestone-fund-archived-c-v2a.png",
    "milestone-quest-board-cleared": "milestone-quest-board-cleared-a-v2a.png",
  } as Record<string, string>;
  for (const asset of milestones) {
    const served = asset.path.replace(/^milestone-icons\//, "icons/ui/");
    expect(asset.runtime_target).toBe(`${runtime}/${served}`);
    const bytes = await readFile(path.join(directory, served));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset.sha256);
    if (asset.path.startsWith("milestone-icons/")) {
      const name = asset.path.slice("milestone-icons/".length, -".png".length);
      expect(asset.sources).toEqual([{ path: `docs/design/assets/reviews/2026-11-30-milestone-icons/${milestoneSources[name]}`, sha256: asset.sha256 }]);
      expect(asset).toMatchObject({ width: 48, height: 48, frames: 1, consumer: "Milestone celebration overlay and adventure log" });
    } else {
      expect(asset.consumer).toBe("Milestone celebration overlay");
    }
  }
  // Spending analysis: one navigation icon.
  const analysisIcon = "icons/ui/nav-analysis.png";
  const analysis = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-analysis");
  expect(analysis.map(({ path }) => path)).toEqual([analysisIcon]);
  expect(analysis[0].sources).toEqual([{ path: "docs/design/assets/reviews/2026-12-23-analysis-icon/nav-analysis.png", sha256: analysis[0].sha256 }]);
  // The floating Mimiku buddy: byte copies of the review files, served under mimiku/buddy/.
  const buddyReviews = { desktop: "2026-12-24-mimiku-buddy", small: "2026-12-25-mimiku-buddy-small" };
  const buddyImages = [
    ...["held", "sleep", "lookbase"].map((state) => `${state}-desktop.png`),
    ...["idle", "happy", "concerned", "held", "sleep", "lookbase"].map((state) => `${state}-small.png`),
  ];
  const reviewFile = (variant: keyof typeof buddyReviews, name: string) => `docs/design/assets/reviews/${buddyReviews[variant]}/${name}`;
  const fromRoot = (file: string) => readFile(path.join(process.cwd(), "..", file));
  const buddy = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-mimiku-buddy");
  expect(buddy.map(({ path }) => path).sort()).toEqual([...buddyImages, "eyes.json"].map((name) => `mimiku-native/buddy/${name}`).sort());
  for (const name of buddyImages) {
    const asset = buddy.find((item) => item.path === `mimiku-native/buddy/${name}`)!;
    const review = reviewFile(name.endsWith("-small.png") ? "small" : "desktop", `mimiku-${name}`);
    expect(asset.runtime_target).toBe(`${runtime}/mimiku/buddy/${name}`);
    expect(asset.sources).toEqual([{ path: review, sha256: asset.sha256 }]);
    expect((await readFile(path.join(directory, `mimiku/buddy/${name}`))).equals(await fromRoot(review))).toBe(true);
  }
  // One data file for both sizes: each half is what its review recorded. The desktop offsets were measured again for Home.
  const walkReview = "docs/design/assets/reviews/2026-12-25-avatar-walk";
  const walkEyes = JSON.parse(String(await fromRoot(`${walkReview}/eyes.json`)));
  const eyes = JSON.parse(await readFile(path.join(directory, "mimiku/buddy/eyes.json"), "utf8"));
  expect(Object.keys(eyes)).toEqual(["desktop", "small", "images"]);
  // The versions of the images these eyes belong to, from the promotion script.
  const shared = ["motion/mimiku-idle-desktop.png", "motion/mimiku-adventure-complete-desktop.png", "mimiku/state-concerned-desktop.png"];
  expect(Object.keys(eyes.images).sort()).toEqual([...buddyImages.map((name) => `mimiku/buddy/${name}`), ...shared].sort());
  for (const [name, sha256] of Object.entries(eyes.images)) {
    expect(createHash("sha256").update(await readFile(path.join(directory, name))).digest("hex"), name).toBe(sha256);
  }
  expect(eyes.desktop).toEqual(walkEyes.desktop);
  expect(eyes.small).toEqual(JSON.parse(String(await fromRoot(reviewFile("small", "eyes.json")))).small);
  // Home: the avatar walks and Mimiku looks at it. Byte copies of the review files.
  const walkImages = [
    ...["desktop", "phone"].flatMap((variant) => avatarNames.flatMap((name) =>
      ["walk-down", "walk-up", "walk-side", "stand-up", "stand-side"].map((pose) =>
        [`avatar-walk/${name}-${pose}-${variant}.png`, `motion/walk/${name}-${pose}-${variant}.png`, `${name}-${pose}-${variant}.png`]))),
    ["mimiku-native/home/lookbase-phone.png", "mimiku/home/lookbase-phone.png", "mimiku-home-lookbase-phone.png"],
  ];
  const homeEyes = "mimiku-native/home/eyes.json";
  const walk = manifest.assets.filter(({ disposition }) => disposition === "promoted-phase-avatar-walk");
  expect(walk.map(({ path }) => path).sort()).toEqual([...walkImages.map(([approved]) => approved), homeEyes].sort());
  for (const [approved, served, review] of walkImages) {
    const asset = walk.find((item) => item.path === approved)!;
    expect(asset.runtime_target).toBe(`${runtime}/${served}`);
    expect(asset.sources).toEqual([{ path: `${walkReview}/${review}`, sha256: asset.sha256 }]);
    expect((await readFile(path.join(directory, served))).equals(await fromRoot(`${walkReview}/${review}`)), served).toBe(true);
  }
  const lookEyes = JSON.parse(await readFile(path.join(directory, "mimiku/home/eyes.json"), "utf8"));
  expect(Object.keys(lookEyes)).toEqual(["desktop", "phone", "images"]);
  // The same desktop art as the buddy's, so the same measurements.
  expect(lookEyes.desktop).toEqual(eyes.desktop);
  expect(lookEyes.phone).toEqual(walkEyes.phone96);
  expect(Object.keys(lookEyes.images).sort()).toEqual([...walkImages.map(([, served]) => served), "mimiku/buddy/lookbase-desktop.png"].sort());
  for (const [name, sha256] of Object.entries(lookEyes.images)) {
    expect(createHash("sha256").update(await readFile(path.join(directory, name))).digest("hex"), name).toBe(sha256);
  }
  const master = manifest.assets.find(({ path }) => path === "mimiku/action-record-ledger-inkline.png")!;
  expect(master.export_method).toBe("local-paper-sample-composite-2r");
  for (const variant of ["desktop", "phone"]) {
    const ledger = notebook.find(({ path }) => path === `motion/mimiku-record-ledger-inkline-${variant}.png`);
    expect(ledger?.sources).toContainEqual({
      path: `docs/design/assets/approved/page-visual-v1/${master.path}`,
      sha256: master.sha256,
    });
    expect(manifest.assets.find(({ path }) => path === `motion/mimiku-record-ledger-${variant}.png`))
      .toMatchObject({ disposition: "superseded-phase-2f", runtime_target: null });
  }

  const files = (await readdir(directory, { recursive: true, withFileTypes: true }))
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
  expect(files.sort()).toEqual([
    ...expected, ...phase2b, ...phase2c, ...phase2d, ...phase2e1, ...phase2e, ...phase2f, ...phaseGuild, ...phaseAvatar, placeholderAvatar,
    ...avatarMotion.map((name) => `motion/${name}.png`), ...mimikuStates.map((name) => `mimiku/state-${name}.png`),
    ...milestoneIcons.map((name) => `icons/ui/${name}.png`), ...celebrationStrips, analysisIcon,
    ...[...buddyImages, "eyes.json"].map((name) => `mimiku/buddy/${name}`),
    ...walkImages.map(([, served]) => served), "mimiku/home/eyes.json",
  ].sort());

  for (const asset of [...promoted, ...added, ...home, ...icons, ...configs, ...warm, ...notebook, ...guild, ...avatars, ...analysis]) {
    expect(asset.runtime_target).toBe(`${runtime}/${asset.path}`);
    const bytes = await readFile(path.join(directory, asset.path));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset.sha256);
  }
});

const mimikuStateConsumers = [
  "src/features/auth/auth-form.tsx",
  "src/app/(public)/features/page.tsx",
  "src/app/offline/page.tsx",
  "src/features/invitations/invite-create-panel.tsx",
  "src/features/invitations/invite-accept-panel.tsx",
  "src/shared/ui/app-route-state.tsx",
] as const;

it.each(assets)("ships %s as a valid %ix%i PNG", async (file, width, height) => {
  const image = await readFile(path.join(process.cwd(), "public/brand", file));

  expect(image.subarray(0, 8).toString("hex")).toBe(pngSignature);
  expect(image.readUInt32BE(16)).toBe(width);
  expect(image.readUInt32BE(20)).toBe(height);
});

it.each([
  ["mimiku/mimiku-master.png", 1024, 1024, "f69a20b714799566fbe21734419e7480655c37f6417cbd224c1e240b448c40ac"],
  ["mimiku/mimiku-model-sheet.png", 1536, 1024, "ce5a64f0109db010c87d3a4e3c0c5b90d4d818589394094541d145d38a383120"],
  ["mimiku/mimiku-states.png", 3072, 512, "3daaf12b2ec91f5e7bebdd515c3da0b0e462d2c6c956233f5c22910d8add54a2"],
  ["pixel-ui/icons-ui.png", 1536, 1024, "c8a4cd0a1523a9daab32d778f1c8226a3199dda0b20bd5f16d8f6e795e224bb4"],
] as const)("keeps source asset %s outside public", async (file, width, height, sha256) => {
  const image = await readFile(
    path.join(process.cwd(), "..", "docs", "design", "assets", "sources", file),
  );

  expect(image.subarray(0, 8).toString("hex")).toBe(pngSignature);
  expect(image.readUInt32BE(16)).toBe(width);
  expect(image.readUInt32BE(20)).toBe(height);
  expect(createHash("sha256").update(image).digest("hex")).toBe(sha256);
});

it.each(mimikuStateConsumers)("draws Mimiku with the native MimikuState in %s", async (sourcePath) => {
  const source = await readFile(path.join(process.cwd(), sourcePath), "utf8");

  expect(source).toContain("<MimikuState");
  expect(source).not.toMatch(/pixelUi(?:Files|Roles)|pixel-ui\/characters|next\/image/);
});
