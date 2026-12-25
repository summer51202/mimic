import eyes from "../../../public/pixel-ui/v1/mimiku/buddy/eyes.json";
import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import { mimikuNativeSize, mimikuStateSource } from "@/shared/brand/mimiku-state";
import { sha256Of, versionedUrl } from "@/shared/pwa/versioned-asset";
import { sceneAssetRoot } from "@/shared/scene/geometry";

import type { BuddyFace, Point } from "./buddy-state";

export type BuddyVariant = "desktop" | "small";
type Sheet = BuddyFace["sheet"];
/** `x`, `y`: where a frame of another size than the box is drawn. */
type Art = { source: string; width: number; height: number; x: number; y: number; frame: number };

const own = (name: string) => `${sceneAssetRoot}/mimiku/buddy/${name}.png`;
/** The SHA-256 of each image that these eyes belong to, written by `assets:promote`. */
const hashes: Record<string, string> = eyes.images;
/** Also under the pupils of the Mimiku on Home. */
export const desktopLookbase = own("lookbase-desktop");
const hashOf = (path: string) => hashes[path.slice(sceneAssetRoot.length + 1)];
const blink = timing.playback.idle.blink_frame;

function artOf(variant: BuddyVariant): { width: number; height: number; sheets: Record<Sheet, Art> } {
  // Phones get the art drawn for 64×67; the 96×100 of the scenes is too large there.
  const { width, height } = variant === "desktop" ? mimikuNativeSize.desktop : { width: 64, height: 67 };
  const versioned = (path: string) => versionedUrl(path, hashOf(path));
  const whole = (path: string, frame = 0): Art => ({ source: versioned(path), width, height, x: 0, y: 0, frame });
  const desktop = variant === "desktop";
  return {
    width,
    height,
    sheets: {
      look: whole(own(`lookbase-${variant}`)),
      blink: whole(desktop ? mimikuStateSource("idle", "desktop") : own("idle-small"), blink),
      held: whole(own(`held-${variant}`)),
      sleep: whole(own(`sleep-${variant}`)),
      concerned: whole(desktop ? mimikuStateSource("concerned", "desktop") : own("concerned-small")),
      // Frames of 120×126 around the same feet.
      happy: desktop
        ? { source: versioned(`${sceneAssetRoot}/motion/mimiku-adventure-complete-desktop.png`), width: 120, height: 126, x: -1, y: -3, frame: 0 }
        : whole(own("happy-small")),
    },
  };
}

export const buddyArt = { desktop: artOf("desktop"), small: artOf("small") } as const;
/** The canvas is this much larger than the box, for the taller happy frames. */
export const buddyMargin = { desktop: { x: 1, y: 3 }, small: { x: 0, y: 0 } } as const;

/** The middle between the two eyes. */
export function eyesOf(variant: BuddyVariant): Point {
  const [a, b] = eyes[variant].eyes.map(({ center }) => center);
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
}

/** `look` is null when the loaded file is not the one that the eyes were measured on. */
export type BuddyImages = Record<Exclude<Sheet, "look">, HTMLImageElement> & { look: HTMLImageElement | null };

/**
 * An image that measured eyes belong to; `other` is called when the loaded file is not that one.
 * Hashes and shows the same bytes. Two requests could be answered with two versions.
 */
export async function loadPaired(source: string, sha256: string, show: (image: HTMLImageElement) => void, other: () => void) {
  const response = await fetch(source);
  if (!response.ok) return;
  const bytes = await response.arrayBuffer();
  if (await sha256Of(bytes) !== sha256) return other();
  const local = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(local);
    show(image);
  };
  image.src = local;
}

/** All of a variant's art or nothing: `ready` is not called when a file is missing. */
export function loadBuddyArt(variant: BuddyVariant, ready: (images: BuddyImages) => void) {
  const images = {} as BuddyImages;
  const entries = Object.entries(buddyArt[variant].sheets) as [Sheet, Art][];
  let waiting = entries.length;
  let canceled = false;
  const loaded = () => {
    waiting -= 1;
    if (!waiting && !canceled) ready(images);
  };
  for (const [sheet, { source }] of entries) {
    if (sheet === "look") {
      const sha256 = hashOf(source.split("?")[0]);
      loadPaired(source, sha256, (image) => {
        images.look = image;
        loaded();
      }, () => {
        images.look = null;
        loaded();
      }).catch(() => undefined);
      continue;
    }
    const image = new Image();
    image.onload = loaded;
    image.src = source;
    images[sheet] = image;
  }
  return () => { canceled = true; };
}

type Eye = { origin: number[]; offsets: number[][]; pupil: { pixels: (string | null)[][] } };

/** On the look base these eyes were measured on. `left`, `top`: where that stands on the canvas. */
export function drawPupils(context: CanvasRenderingContext2D, measured: Eye[], look: number, left = 0, top = 0) {
  for (const { origin, offsets, pupil } of measured) {
    const [x, y] = offsets[look];
    pupil.pixels.forEach((row, dy) => row.forEach((color, dx) => {
      if (!color) return;
      context.fillStyle = color;
      context.fillRect(left + origin[0] + x + dx, top + origin[1] + y + dy, 1, 1);
    }));
  }
}

/** Draws in native pixels only: the canvas has one pixel for every pixel of the art. */
export function drawBuddy(context: CanvasRenderingContext2D, variant: BuddyVariant, images: BuddyImages, face: BuddyFace) {
  const margin = buddyMargin[variant];
  // Without its own look base: the first idle frame, a whole picture with the eyes in it. Never pupils on other art.
  const wholeFace = face.sheet === "look" && !images.look;
  const sheet = wholeFace ? "blink" : face.sheet;
  const art = buddyArt[variant].sheets[sheet];
  const frame = wholeFace ? 0 : face.sheet === "happy" ? face.frame : art.frame;
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.drawImage(images[sheet]!, frame * art.width, 0, art.width, art.height,
    margin.x + art.x, margin.y + art.y, art.width, art.height);
  if (face.sheet !== "look" || wholeFace) return;
  drawPupils(context, eyes[variant].eyes, face.look, margin.x, margin.y);
}
