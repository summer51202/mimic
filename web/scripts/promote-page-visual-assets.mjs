import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const approved = join(root, "docs/design/assets/approved/page-visual-v1");
const manifestPath = join(approved, "production-asset-manifest.json");
const runtime = "web/public/pixel-ui/v1";
const phase2a = [
  "frames/frame-dialogue.png",
  "props/landing/torch-high-desktop.png",
  "props/landing/torch-low-desktop.png",
  "props/landing/torch-phone.png",
  ...["desktop", "phone"].flatMap((variant) => [
    `scenes/landing/${variant}-architecture.png`,
    `scenes/landing/${variant}-ground-light.png`,
    ...["mimiku", "ranger", "warrior"].map(
      (actor) => `scenes/landing/actors/${actor}-${variant}.png`,
    ),
    ...["bats", "wall-carving-hidden", "chest-closed", "map-crate", "sign"].map(
      (prop) => `props/landing/${prop}-${variant}.png`,
    ),
    `props/shared/campfire-${variant}.png`,
    `motion/title-blink-${variant}.png`,
  ]),
];

const phase2b = ["desktop", "phone"].flatMap((variant) => [
  ...["latch-release", "unlatched", "cracked", "half-open", "opening-wide", "near-open", "open"]
    .map((frame) => `props/landing/chest-${frame}-${variant}.png`),
  `props/landing/wall-carving-revealed-${variant}.png`,
  `motion/campfire-${variant}.png`,
]);
const phase2c = ["desktop", "phone"].flatMap((variant) => [
  `scenes/home/${variant}-architecture.png`,
  `scenes/home/${variant}-ground-light.png`,
  `scenes/home/actors/mimiku-${variant}.png`,
  `motion/mimiku-idle-${variant}.png`,
]);
const phase2d = [
  ...["nav-home", "nav-adventure-log", "nav-guild", "nav-tasks", "nav-settings", "action-record-expense"]
    .map((name) => `icons/ui/${name}.png`),
];
const installIcons = ["favicon-16", "favicon-32", "icon-192", "icon-512", "icon-maskable-192", "icon-maskable-512"];
const phase2e = installIcons.map((name) => `icons/install-warm/${name}.png`);

const phase2e1 = [
  "frames/frames.json",
  "motion/motion-timing.json",
  "scenes/home/layout.json",
  "scenes/landing/layout.json",
];

const retiredLedger = ["desktop", "phone"].map((variant) => `motion/mimiku-record-ledger-${variant}.png`);
const ledgerTiming = "motion/motion-timing.json";
const ledgerMaster = "mimiku/action-record-ledger-inkline.png";
const ledgerStrips = ["desktop", "phone"].map((variant) => `motion/mimiku-record-ledger-inkline-${variant}.png`);
const phase2f = [
  ...ledgerStrips,
  "frames/frame-notebook.png",
  ...["event-expense", "event-contribution", "event-reimbursement", "event-shortfall",
    "status-lock", "status-offline", "mode-personal", "mode-shared", "mode-pooled"]
    .map((name) => `icons/ui/${name}.png`),
];

const phaseGuild = [
  "frames/frame-wood.png",
  ...["event-settlement", "event-correction", "event-return"].map((name) => `icons/ui/${name}.png`),
];

const avatarClasses = ["warrior", "mage", "ranger", "rogue", "alchemist", "bard", "cartographer", "physician"];
const phaseAvatar = avatarClasses.map((name) => `avatars/${name}-portrait.png`);
// UX track 3: the portrait shown before a class is chosen (review 2026-12-07-avatar-placeholder, candidate C).
const phaseAvatarPlaceholder = ["avatars/placeholder-portrait.png"];
// The 192 `-full` masters stay approved as source art; Home uses the motion sheets instead.
const retiredAvatarFull = avatarClasses.map((name) => `avatars/${name}-full.png`);
// Approved as `avatar-motion/avatar-<class>-<variant>-sheet.png`, served as `motion/avatar-<class>-<variant>.png`.
const phaseAvatarMotion = ["desktop", "phone"].flatMap((variant) =>
  avatarClasses.map((name) => `avatar-motion/avatar-${name}-${variant}-sheet.png`));
// Approved as `mimiku-native/mimiku-<state>-<variant>.png`, served as `mimiku/state-<state>-<variant>.png`.
const phaseMimikuStates = ["serious", "reminder", "concerned", "working"].flatMap((state) =>
  ["desktop", "phone"].map((variant) => `mimiku-native/mimiku-${state}-${variant}.png`));
// Approved as `milestone-icons/milestone-<kind>.png`, served as `icons/ui/milestone-<kind>.png`; the Mimiku
// adventure-complete strips keep their `motion/` path.
const milestoneIcons = ["settlement-round", "fund-archived", "quest-board-cleared"]
  .map((name) => `milestone-icons/milestone-${name}.png`);
const phaseMilestones = [
  ...milestoneIcons,
  ...["desktop", "phone"].map((variant) => `motion/mimiku-adventure-complete-${variant}.png`),
];
// Spending analysis: the navigation icon (review 2026-12-23-analysis-icon).
const phaseAnalysis = ["icons/ui/nav-analysis.png"];
// The floating Mimiku buddy (reviews 2026-12-24-mimiku-buddy and 2026-12-25-mimiku-buddy-small): approved under
// `mimiku-native/buddy/`, served under `mimiku/buddy/`. The other desktop states are art that is already served.
const phaseMimikuBuddy = [
  ...["held", "sleep", "lookbase"].map((state) => `mimiku-native/buddy/${state}-desktop.png`),
  ...["idle", "happy", "concerned", "held", "sleep", "lookbase"].map((state) => `mimiku-native/buddy/${state}-small.png`),
  "mimiku-native/buddy/eyes.json",
];
// What the buddy draws with these eyes, the art shared with the scenes included. `eyes.json` records the SHA-256 of
// each: the addresses get their version from it, and pupils are only drawn on the look base they were measured on.
const buddyEyes = "mimiku-native/buddy/eyes.json";
const buddyArt = [
  ...phaseMimikuBuddy.filter((path) => path !== buddyEyes),
  "motion/mimiku-idle-desktop.png",
  "motion/mimiku-adventure-complete-desktop.png",
  "mimiku-native/mimiku-concerned-desktop.png",
];
// The avatar walks on Home and Mimiku looks at it (review 2026-12-25-avatar-walk): approved under `avatar-walk/` and
// `mimiku-native/home/`, served under `motion/walk/` and `mimiku/home/`.
const homeEyes = "mimiku-native/home/eyes.json";
const phaseAvatarWalk = [
  ...["desktop", "phone"].flatMap((variant) => avatarClasses.flatMap((name) =>
    ["walk-down", "walk-up", "walk-side", "stand-up", "stand-side"].map((pose) => `avatar-walk/${name}-${pose}-${variant}.png`))),
  "mimiku-native/home/lookbase-phone.png",
  homeEyes,
];
// As above: every image drawn with these eyes or for the walk, for the versions in the addresses.
const homeArt = [...phaseAvatarWalk.filter((path) => path !== homeEyes), "mimiku-native/buddy/lookbase-desktop.png"];
const runtimePath = (path) => phaseAvatarMotion.includes(path)
  ? path.replace(/^avatar-motion\/(.*)-sheet\.png$/, "motion/$1.png")
  : phaseMimikuStates.includes(path)
    ? path.replace(/^mimiku-native\/mimiku-(.*)\.png$/, "mimiku/state-$1.png")
    : milestoneIcons.includes(path)
      ? path.replace(/^milestone-icons\//, "icons/ui/")
      : phaseMimikuBuddy.includes(path) || phaseAvatarWalk.includes(path)
        ? path.replace(/^mimiku-native\//, "mimiku/").replace(/^avatar-walk\//, "motion/walk/")
        : path;

const dispositions = new Map([
  ...phaseAvatarWalk.map((path) => [path, "promoted-phase-avatar-walk"]),
  ...phaseMimikuBuddy.map((path) => [path, "promoted-phase-mimiku-buddy"]),
  ...phaseAnalysis.map((path) => [path, "promoted-phase-analysis"]),
  ...phaseMilestones.map((path) => [path, "promoted-phase-milestones"]),
  ...phaseMimikuStates.map((path) => [path, "promoted-phase-mimiku-states"]),
  ...phaseAvatarMotion.map((path) => [path, "promoted-phase-avatar-motion"]),
  ...phaseAvatarPlaceholder.map((path) => [path, "promoted-phase-avatar-placeholder"]),
  ...phaseAvatar.map((path) => [path, "promoted-phase-avatar"]),
  ...phaseGuild.map((path) => [path, "promoted-phase-guild"]),
  ...phase2f.map((path) => [path, "promoted-phase-2f"]),
  ...phase2a.map((path) => [path, "promoted-phase-2a"]),
  ...phase2b.map((path) => [path, "promoted-phase-2b"]),
  ...phase2c.map((path) => [path, "promoted-phase-2c"]),
  ...phase2d.map((path) => [path, "promoted-phase-2d"]),
  ...phase2e1.map((path) => [path, "promoted-phase-2e1"]),
  ...phase2e.map((path) => [path, "promoted-phase-2e"]),
]);
const selections = new Map([
  ["--phase-avatar-walk", { paths: phaseAvatarWalk, label: "Phase Avatar walk" }],
  ["--phase-mimiku-buddy", { paths: phaseMimikuBuddy, label: "Phase Mimiku buddy" }],
  ["--phase-analysis", { paths: phaseAnalysis, label: "Phase analysis" }],
  ["--phase-milestones", { paths: phaseMilestones, label: "Phase milestones" }],
  ["--phase-mimiku-states", { paths: phaseMimikuStates, label: "Phase Mimiku states" }],
  ["--phase-avatar-motion", { paths: phaseAvatarMotion, label: "Phase Avatar motion" }],
  ["--phase-avatar-placeholder", { paths: phaseAvatarPlaceholder, label: "Avatar placeholder" }],
  ["--phase-avatar", { paths: phaseAvatar, label: "Phase Avatar" }],
  ["--phase-guild", { paths: phaseGuild, label: "Phase Guild" }],
  ["--phase-2f", { paths: [...phase2f, ledgerTiming], label: "Phase 2F" }],
  ["--phase-2d", { paths: phase2d, label: "Phase 2D" }],
  ["--phase-2e1", { paths: phase2e1, label: "Phase 2E-1" }],
  ["--phase-2e", { paths: phase2e, label: "Phase 2E" }],
]);
const args = process.argv.slice(2);
const selection = args.length ? selections.get(args[0]) : {
  paths: [...dispositions.keys()],
  label: "Phase 2A–Avatar walk",
};
if (args.length > 1 || !selection) {
  throw new Error("Usage: npm run assets:promote -- [--phase-2d|--phase-2e1|--phase-2e|--phase-2f|--phase-guild|--phase-avatar|--phase-avatar-placeholder|--phase-avatar-motion|--phase-mimiku-states|--phase-milestones|--phase-analysis|--phase-mimiku-buddy|--phase-avatar-walk]");
}

const manifestText = await readFile(manifestPath, "utf8");
const manifest = JSON.parse(manifestText);
const assets = selection.paths.map((path) => {
  const asset = manifest.assets.find((entry) => entry.path === path);
  if (!asset) throw new Error(`Missing approved manifest entry: ${path}`);
  return asset;
});

async function verifyHash(file, asset) {
  const hash = createHash("sha256").update(await readFile(file)).digest("hex");
  if (hash !== asset.sha256) throw new Error(`SHA-256 mismatch: ${file}`);
}

// Validate every source before changing any runtime file.
for (const asset of assets) await verifyHash(join(approved, asset.path), asset);
if (assets.some(({ path }) => ledgerStrips.includes(path))) {
  const master = manifest.assets.find(({ path }) => path === ledgerMaster);
  if (!master) throw new Error(`Missing approved manifest entry: ${ledgerMaster}`);
  await verifyHash(join(approved, ledgerMaster), master);
  for (const strip of assets.filter(({ path }) => ledgerStrips.includes(path))) {
    if (!strip.sources.some(({ path, sha256 }) => path.endsWith(`/${ledgerMaster}`) && sha256 === master.sha256)) {
      throw new Error(`Stale ledger master lineage: ${strip.path}`);
    }
  }
}

for (const asset of assets) {
  const target = `${runtime}/${runtimePath(asset.path)}`;
  const destination = join(root, target);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(join(approved, asset.path), destination);
  await verifyHash(destination, asset);
  asset.runtime_target = target;
  asset.disposition = dispositions.get(asset.path);
}

for (const [eyesPath, art] of [[buddyEyes, buddyArt], [homeEyes, homeArt]]) {
  if (!selection.paths.some((path) => path === eyesPath || art.includes(path))) continue;
  const eyesAsset = manifest.assets.find(({ path }) => path === eyesPath);
  await verifyHash(join(approved, eyesPath), eyesAsset);
  const eyes = JSON.parse(await readFile(join(approved, eyesPath), "utf8"));
  eyes.images = Object.fromEntries(art.map((path) =>
    [runtimePath(path), manifest.assets.find((asset) => asset.path === path).sha256]));
  const text = JSON.stringify(eyes, null, 2) + "\n";
  for (const file of [join(approved, eyesPath), join(root, eyesAsset.runtime_target)]) await writeFile(file, text);
  eyesAsset.sha256 = createHash("sha256").update(text).digest("hex");
}

const updated = JSON.stringify(manifest, null, 2) + "\n";
const formatted = manifestText.includes("\r\n") ? updated.replaceAll("\n", "\r\n") : updated;
if (formatted !== manifestText) await writeFile(manifestPath, formatted);
if (selection.paths.includes(phase2e[0])) {
  for (const name of installIcons) {
    await rm(join(root, runtime, "icons/install", `${name}.png`), { force: true });
  }
}
if (selection.paths.includes(phase2f[0])) {
  for (const asset of retiredLedger) {
    await rm(join(root, runtime, asset), { force: true });
  }
}
if (selection.paths.includes(phaseMimikuStates[0])) {
  for (const asset of retiredAvatarFull) {
    await rm(join(root, runtime, asset), { force: true });
  }
}
console.log(`Verified SHA-256 for ${assets.length} ${selection.label} assets.`);
