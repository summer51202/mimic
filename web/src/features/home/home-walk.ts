import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import type { SceneVariant } from "@/shared/scene/use-scene-motion";

/**
 * Where the avatar on Home may go, as pure functions: no DOM, timer or clock in here. A point is where its feet are, in
 * pixels of the scene. The area itself is data (`walk` in `layout.json`).
 */
export type Point = { x: number; y: number };
export type Facing = "down" | "up" | "left" | "right";
/** `rect` (x, y, width, height) cuts a corner off the bounds; an ellipse stands on the floor and stops the avatar. */
type Blocker = { id: string; rect?: number[]; center?: number[]; radius?: number[] };
export type WalkArea = { bounds: { left: number; top: number; right: number; bottom: number }; blockers: Blocker[] };

export const walkAreas: Record<SceneVariant, WalkArea> = { desktop: layout.desktop.walk, phone: layout.phone.walk };

export const walkTiming = {
  /** Scene pixels in a second. */
  speed: { desktop: 110, phone: 80 },
  frame: 150,
  /** How long it stands with its back or side to the reader before it turns round. */
  stand: 4000,
  /** Between two greetings of Mimiku. */
  greetEvery: 10_000,
} as const;
/** This near to Mimiku's feet, the avatar is with her. */
const beside = { desktop: 90, phone: 70 } as const;

const whole = ({ x, y }: Point): Point => ({ x: Math.round(x), y: Math.round(y) });
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const inRect = ([x, y, width, height]: number[], at: Point) => at.x >= x && at.x < x + width && at.y >= y && at.y < y + height;
const inEllipse = ({ center, radius }: Blocker, at: Point) => !!center && !!radius
  && ((at.x - center[0]) / radius[0]) ** 2 + ((at.y - center[1]) / radius[1]) ** 2 < 1;
const inBounds = ({ left, top, right, bottom }: WalkArea["bounds"], { x, y }: Point) => x >= left && x <= right && y >= top && y <= bottom;

export const isFree = ({ bounds, blockers }: WalkArea, at: Point) => inBounds(bounds, at)
  && !blockers.some((blocker) => blocker.rect ? inRect(blocker.rect, at) : inEllipse(blocker, at));

/** The four points just outside a rectangle's corners, or beside `at` on its four sides. */
const around = ([x, y, width, height]: number[], at?: Point): Point[] => at
  ? [{ x: x - 1, y: at.y }, { x: x + width, y: at.y }, { x: at.x, y: y - 1 }, { x: at.x, y: y + height }]
  : [x - 1, x + width].flatMap((left) => [y - 1, y + height].map((top) => ({ x: left, y: top })));
const nearest = (points: Point[], to: Point) => points.reduce<Point | null>((best, point) =>
  !best || Math.hypot(point.x - to.x, point.y - to.y) < Math.hypot(best.x - to.x, best.y - to.y) ? point : best, null);

/** The nearest point of the floor. It may lie inside the fire or Mimiku: a walk there ends beside them. */
export function toFloor({ bounds, blockers }: WalkArea, wanted: Point): Point {
  const { x, y } = whole(wanted);
  const at = { x: Math.max(bounds.left, Math.min(x, bounds.right)), y: Math.max(bounds.top, Math.min(y, bounds.bottom)) };
  const rect = blockers.find((blocker) => blocker.rect && inRect(blocker.rect, at))?.rect;
  return rect ? nearest(around(rect, at).filter((point) => inBounds(bounds, point)), at) ?? at : at;
}

/** As far as the avatar comes on a straight line. */
function straight(area: WalkArea, from: Point, to: Point): Point {
  const steps = Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)));
  let end = from;
  for (let step = 1; step <= steps; step += 1) {
    const next = step === steps ? to : { x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps };
    if (!isFree(area, whole(next))) break;
    end = next;
  }
  return end;
}

/**
 * The ends of the straight lines of a walk; empty when there is no way to go. One line, unless a cut-off corner of the
 * room lies between: then round that corner.
 */
export function planWalk(area: WalkArea, from: Point, wanted: Point): Point[] {
  const target = toFloor(area, wanted);
  const alone = (blocker: Blocker): WalkArea => ({ bounds: area.bounds, blockers: [blocker] });
  const corners = area.blockers.filter((blocker) => blocker.rect && !same(straight(alone(blocker), from, target), target))
    .flatMap((blocker) => around(blocker.rect!).filter((corner) => isFree(area, corner)))
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  const path: Point[] = [];
  let at = from;
  for (const next of [...corners, target]) {
    const end = straight(area, at, next);
    if (!same(end, at)) path.push(whole(end));
    if (!same(end, next)) break;
    at = end;
  }
  return path;
}

/** One step with the keys. Along an edge the avatar goes on in the direction that is free. */
export function stepWalk(area: WalkArea, at: Point, direction: Point, distance: number): Point {
  const length = Math.hypot(direction.x, direction.y);
  if (!length) return at;
  const by = { x: (direction.x / length) * distance, y: (direction.y / length) * distance };
  for (const [x, y] of [[by.x, by.y], [by.x, 0], [0, by.y]]) {
    if (!x && !y) continue;
    const end = straight(area, at, { x: at.x + x, y: at.y + y });
    if (!same(end, at)) return end;
  }
  return at;
}

/** The longer axis decides. */
export function facingOf(dx: number, dy: number, before: Facing): Facing {
  if (!dx && !dy) return before;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "up" : "down";
}

/** The art for a direction: left is the side view, mirrored. */
export function poseOf(facing: Facing, walking: boolean) {
  const view = facing === "left" || facing === "right" ? "side" : facing;
  if (walking) return `walk-${view}` as const;
  // Facing the reader is the avatar's own idle animation.
  return view === "down" ? null : `stand-${view}` as const;
}

/** Whether the avatar is with Mimiku. */
export function isBeside(variant: SceneVariant, at: Point) {
  const [x, y] = walkAreas[variant].blockers.find(({ id }) => id === "mimiku")!.center!;
  return Math.hypot(at.x - x, at.y - y) <= beside[variant];
}

/** `met`: this visit has had its greeting. `at`: when the last greeting was. */
export type Visit = { met: boolean; at: number | null };

/** One greeting for a visit, when the avatar has stopped; the next after it has gone away and come back. */
export function stepVisit(visit: Visit, near: boolean, stopped: boolean, now: number): { visit: Visit; greet: boolean } {
  if (!near) return { visit: visit.met ? { ...visit, met: false } : visit, greet: false };
  if (!stopped || visit.met || (visit.at !== null && now - visit.at < walkTiming.greetEvery)) return { visit, greet: false };
  return { visit: { met: true, at: now }, greet: true };
}

const placeKey = "mimic.home.walk";
const isRatio = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= 1;

function readAll(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(placeKey) ?? "null");
    return all && typeof all === "object" && !Array.isArray(all) ? all as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

/** Kept on this device as shares of the area, for each scene its own. Null: not kept, or not readable. */
export function readPlace(variant: SceneVariant, area = walkAreas[variant]): Point | null {
  const { x, y } = (readAll()[variant] ?? {}) as { x?: unknown; y?: unknown };
  if (!isRatio(x) || !isRatio(y)) return null;
  const { left, top, right, bottom } = area.bounds;
  const at = toFloor(area, { x: left + x * (right - left), y: top + y * (bottom - top) });
  if (isFree(area, at)) return at;
  // The area has changed since: beside what stands there now.
  for (let ring = 1; ring <= right - left; ring += 1) {
    const points: Point[] = [];
    for (let turn = 0; turn < 32; turn += 1) {
      const point = whole({ x: at.x + ring * Math.cos((turn * Math.PI) / 16), y: at.y + ring * Math.sin((turn * Math.PI) / 16) });
      if (isFree(area, point)) points.push(point);
    }
    if (points.length) return nearest(points, at);
  }
  return null;
}

export function savePlace(variant: SceneVariant, at: Point) {
  const { left, top, right, bottom } = walkAreas[variant].bounds;
  try {
    localStorage.setItem(placeKey, JSON.stringify({
      ...readAll(), [variant]: { x: (at.x - left) / (right - left), y: (at.y - top) / (bottom - top) },
    }));
  } catch {
    // It stands there for this visit.
  }
}
