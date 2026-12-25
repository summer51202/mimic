import eyes from "../../../public/pixel-ui/v1/mimiku/buddy/eyes.json";
import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import { mimikuNativeSize, mimikuStateSource } from "@/shared/brand/mimiku-state";
import { sceneAssetRoot } from "@/shared/scene/geometry";

import type { BuddyFace, Point } from "./buddy-state";

export type BuddyVariant = "desktop" | "small";
type Sheet = BuddyFace["sheet"];
/** `x`, `y`: where a frame of another size than the box is drawn. */
type Art = { source: string; width: number; height: number; x: number; y: number; frame: number };

const own = (name: string) => `${sceneAssetRoot}/mimiku/buddy/${name}.png`;
const blink = timing.playback.idle.blink_frame;

function artOf(variant: BuddyVariant): { width: number; height: number; sheets: Record<Sheet, Art> } {
  // Phones get the art drawn for 64×67; the 96×100 of the scenes is too large there.
  const { width, height } = variant === "desktop" ? mimikuNativeSize.desktop : { width: 64, height: 67 };
  const whole = (source: string, frame = 0): Art => ({ source, width, height, x: 0, y: 0, frame });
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
        ? { source: `${sceneAssetRoot}/motion/mimiku-adventure-complete-desktop.png`, width: 120, height: 126, x: -1, y: -3, frame: 0 }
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

export type BuddyImages = Record<Sheet, HTMLImageElement>;

/** All of a variant's art or nothing: `ready` is not called when a file is missing. */
export function loadBuddyArt(variant: BuddyVariant, ready: (images: BuddyImages) => void) {
  const images = {} as BuddyImages;
  const entries = Object.entries(buddyArt[variant].sheets) as [Sheet, Art][];
  let waiting = entries.length;
  let canceled = false;
  for (const [sheet, { source }] of entries) {
    const image = new Image();
    image.onload = () => {
      waiting -= 1;
      if (!waiting && !canceled) ready(images);
    };
    image.src = source;
    images[sheet] = image;
  }
  return () => { canceled = true; };
}

/** Draws in native pixels only: the canvas has one pixel for every pixel of the art. */
export function drawBuddy(context: CanvasRenderingContext2D, variant: BuddyVariant, images: BuddyImages, face: BuddyFace) {
  const margin = buddyMargin[variant];
  const art = buddyArt[variant].sheets[face.sheet];
  const frame = face.sheet === "happy" ? face.frame : art.frame;
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.drawImage(images[face.sheet], frame * art.width, 0, art.width, art.height,
    margin.x + art.x, margin.y + art.y, art.width, art.height);
  if (face.sheet !== "look") return;
  for (const { origin, offsets, pupil } of eyes[variant].eyes) {
    const [x, y] = offsets[face.look];
    pupil.pixels.forEach((row, dy) => row.forEach((color, dx) => {
      if (!color) return;
      context.fillStyle = color;
      context.fillRect(margin.x + origin[0] + x + dx, margin.y + origin[1] + y + dy, 1, 1);
    }));
  }
}
