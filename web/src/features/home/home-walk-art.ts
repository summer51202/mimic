import eyes from "../../../public/pixel-ui/v1/mimiku/home/eyes.json";
import type { AvatarClass } from "@/shared/avatar/avatar-classes";
import { desktopLookbase, drawPupils, loadPaired } from "@/shared/buddy/buddy-art";
import { versionedUrl } from "@/shared/pwa/versioned-asset";
import { sceneAssetRoot } from "@/shared/scene/geometry";
import type { SceneVariant } from "@/shared/scene/use-scene-motion";

import type { poseOf } from "./home-walk";

export type WalkPose = NonNullable<ReturnType<typeof poseOf>>;
const poses: WalkPose[] = ["walk-down", "walk-up", "walk-side", "stand-up", "stand-side"];

/** The SHA-256 of every image of a walk on Home, written by `assets:promote`. */
const hashes: Record<string, string> = eyes.images;
const hashOf = (path: string) => hashes[path.slice(sceneAssetRoot.length + 1)];

export function walkSheet(avatarClass: AvatarClass, variant: SceneVariant, pose: WalkPose) {
  const path = `${sceneAssetRoot}/motion/walk/${avatarClass}-${pose}-${variant}.png`;
  return { source: versionedUrl(path, hashOf(path)), frames: pose.startsWith("walk") ? 4 : 1 };
}

/** Once for a page view. The images are held here, so that the browser draws them without another request. */
const sheets = new Map<string, { image: HTMLImageElement; ready: boolean; waiting: Set<() => void> }>();

export const isSheetReady = (source: string) => sheets.get(source)?.ready === true;

/** Asks for all of a class's walking art; `changed` is called for every sheet that arrives. */
export function loadWalkSheets(avatarClass: AvatarClass, variant: SceneVariant, changed: () => void) {
  const sources = poses.map((pose) => walkSheet(avatarClass, variant, pose).source);
  for (const source of sources) {
    const known = sheets.get(source);
    if (known) {
      known.waiting.add(changed);
      continue;
    }
    const image = new Image();
    const sheet = { image, ready: false, waiting: new Set([changed]) };
    sheets.set(source, sheet);
    const arrived = () => {
      sheet.ready = true;
      sheet.waiting.forEach((tell) => tell());
      sheet.waiting.clear();
    };
    image.onload = () => {
      // Decoded before it is shown: no empty frame.
      if (typeof image.decode === "function") image.decode().then(arrived, arrived);
      else arrived();
    };
    // The next walk asks again.
    image.onerror = () => sheets.delete(source);
    image.src = source;
  }
  return () => sources.forEach((source) => sheets.get(source)?.waiting.delete(changed));
}

const lookbase = { desktop: desktopLookbase, phone: `${sceneAssetRoot}/mimiku/home/lookbase-phone.png` };

/** The middle between Home Mimiku's eyes, from the top left corner of her cell. */
export function homeEyes(variant: SceneVariant) {
  const [a, b] = eyes[variant].eyes.map(({ center }) => center);
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
}

/** Not `ready` when the file is missing or is not the one these eyes were measured on: then she keeps her idle face. */
export function loadHomeLook(variant: SceneVariant, ready: (image: HTMLImageElement) => void) {
  let canceled = false;
  const path = lookbase[variant];
  loadPaired(versionedUrl(path, hashOf(path)), hashOf(path), (image) => { if (!canceled) ready(image); }, () => undefined)
    .catch(() => undefined);
  return () => { canceled = true; };
}

export function drawHomeLook(context: CanvasRenderingContext2D, variant: SceneVariant, image: HTMLImageElement, look: number) {
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.drawImage(image, 0, 0);
  drawPupils(context, eyes[variant].eyes, look);
}
