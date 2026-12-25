import { useEffect, type RefObject } from "react";

import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import type { AvatarClass } from "@/shared/avatar/avatar-classes";
import { buddyTiming, lookDirection } from "@/shared/buddy/buddy-state";
import { coveredBy, isPaused } from "@/shared/buddy/mimiku-buddy";
import { drawFrame } from "@/shared/scene/sprite";
import type { SceneVariant } from "@/shared/scene/use-scene-motion";
import { celebrationActive } from "../milestones/milestone-signal";

import type { HomeMimiku } from "./home-mimiku";
import {
  facingOf, isBeside, planWalk, poseOf, readPlace, savePlace, stepVisit, stepWalk, walkAreas, walkTiming, type Facing, type Point, type Visit,
} from "./home-walk";
import { homeEyes, isSheetReady, loadWalkSheets, walkSheet } from "./home-walk-art";

const keyDirections: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};
/** After a pause of the browser the avatar goes on from where it was, and does not jump. */
const longestFrame = 100;
/** One press of a key without motion goes as far as this much walking. */
const calmStep = 200;

/**
 * The avatar walks on Home: to a tap on the floor, and with the arrow keys or WASD while the desktop scene has the focus.
 * Where it may go and what follows from it is in `home-walk.ts`. One animation frame loop, only while it walks.
 */
export function useHomeWalk(
  stageRef: RefObject<HTMLElement | null>, mimikuRef: RefObject<HomeMimiku | null>, avatarClass: AvatarClass | null,
) {
  useEffect(() => {
    if (!avatarClass) return;
    const stops = (["desktop", "phone"] as const).map((variant) =>
      startWalker(stageRef.current!.querySelector<HTMLElement>(`[data-home-viewport="${variant}"]`)!, variant, avatarClass, mimikuRef));
    return () => stops.forEach((stop) => stop());
  }, [avatarClass, mimikuRef, stageRef]);
}

function startWalker(viewport: HTMLElement, variant: SceneVariant, avatarClass: AvatarClass, mimikuRef: RefObject<HomeMimiku | null>) {
  const scene = viewport.querySelector<HTMLElement>("[data-home-scene]")!;
  const layer = scene.querySelector<HTMLElement>('[data-layer="avatar"]')!;
  const sheet = layer.querySelector<HTMLElement>("[data-home-walk]")!;
  const mimiku = scene.querySelector<HTMLElement>('[data-layer="mimiku"]')!;
  const area = walkAreas[variant];
  const slot = layout[variant].avatarSlots[avatarClass];
  const [groundX, groundY] = slot.ground;
  const mimikuBox = layout[variant].layers.find(({ id }) => id === "mimiku")!;
  const eyes = homeEyes(variant);

  let at: Point = readPlace(variant) ?? { x: groundX, y: groundY };
  let facing: Facing = "down";
  let pose: "idle" | "stand" | "walk" = "idle";
  let path: Point[] = [];
  const keys = new Set<string>();
  // Coming back to a page where it already stands with her is no visit.
  let visit: Visit = { met: isBeside(variant, at), at: null };
  let request: number | undefined;
  let last = 0;
  let began = 0;
  let turnTimer: ReturnType<typeof setTimeout> | undefined;
  let lookTimer: ReturnType<typeof setTimeout> | undefined;
  let cancelLoad: (() => void) | undefined;

  const isCalm = () => isPaused() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  const isShown = () => getComputedStyle(viewport).display !== "none";
  const mayWalk = () => isShown() && !("ledger" in scene.dataset) && !celebrationActive() && !document.querySelector(coveredBy);
  const isMoving = () => path.length > 0 || keys.size > 0;

  function render(now: number) {
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    layer.style.setProperty("--layer-x", String(x - (groundX - slot.x)));
    layer.style.setProperty("--layer-y", String(y - (groundY - slot.y)));
    layer.style.zIndex = String(y);
    const name = pose === "idle" ? null : poseOf(facing, pose === "walk");
    const art = name && walkSheet(avatarClass, variant, name);
    // Until its art is there, the avatar glides in its idle pose.
    if (!art || !isSheetReady(art.source)) {
      delete layer.dataset.walk;
      return;
    }
    if (layer.dataset.walk !== name) {
      sheet.style.backgroundImage = `url(${art.source})`;
      sheet.style.setProperty("--sheet-frames", String(art.frames));
      layer.dataset.walk = name;
    }
    layer.toggleAttribute("data-mirrored", facing === "left");
    drawFrame(sheet, Math.floor(Math.max(0, now - began) / walkTiming.frame) % art.frames);
  }

  function watch() {
    clearTimeout(lookTimer);
    // At the middle of the avatar, not at its feet.
    mimikuRef.current?.look(mimiku, variant, lookDirection(
      at.x - (mimikuBox.x + eyes.x), at.y - (groundY - slot.y) + slot.height / 2 - (mimikuBox.y + eyes.y)));
  }

  /** `greeting`: it has arrived by itself, not been stopped by something in front of the scene. */
  function rest(greeting: boolean) {
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
    path = [];
    keys.clear();
    at = { x: Math.round(at.x), y: Math.round(at.y) };
    pose = facing === "down" ? "idle" : "stand";
    const now = performance.now();
    render(now);
    savePlace(variant, at);
    clearTimeout(turnTimer);
    turnTimer = setTimeout(() => {
      facing = "down";
      pose = "idle";
      render(performance.now());
    }, walkTiming.stand);
    clearTimeout(lookTimer);
    lookTimer = setTimeout(() => mimikuRef.current?.look(mimiku, variant, null), buddyTiming.look);
    const next = stepVisit(visit, isBeside(variant, at), greeting, now);
    visit = next.visit;
    if (next.greet) mimikuRef.current?.greet(mimiku);
  }

  function turn(dx: number, dy: number) {
    facing = facingOf(dx, dy, facing);
  }

  /** Without motion: there at once, facing the way it went. */
  function jump() {
    for (const next of path) {
      turn(next.x - at.x, next.y - at.y);
      at = next;
    }
    watch();
    rest(true);
  }

  function follow(distance: number) {
    let left = distance;
    while (path.length && left > 0) {
      const [next] = path;
      const dx = next.x - at.x;
      const dy = next.y - at.y;
      const far = Math.hypot(dx, dy);
      turn(dx, dy);
      if (far <= left) {
        at = next;
        path.shift();
      } else {
        at = { x: at.x + (dx / far) * left, y: at.y + (dy / far) * left };
      }
      left -= far;
    }
  }

  function direction(): Point {
    const sum = { x: 0, y: 0 };
    // The arrow and the letter of one direction count once.
    for (const { x, y } of new Set([...keys].map((key) => keyDirections[key]))) {
      sum.x += x;
      sum.y += y;
    }
    return { x: Math.sign(sum.x), y: Math.sign(sum.y) };
  }

  function steer(distance: number) {
    const to = direction();
    const before = at;
    at = stepWalk(area, at, to, distance);
    turn(to.x, to.y);
    // Against an edge it stands, for as long as the key is down.
    pose = at === before ? "stand" : "walk";
  }

  function tick(now: number) {
    request = undefined;
    if (!mayWalk()) return rest(false);
    if (isCalm()) return keys.size ? rest(true) : jump();
    const distance = (Math.max(0, Math.min(now - last, longestFrame)) / 1000) * walkTiming.speed[variant];
    last = now;
    if (keys.size) steer(distance);
    else {
      pose = "walk";
      follow(distance);
    }
    if (!isMoving()) return rest(true);
    visit = stepVisit(visit, isBeside(variant, at), false, now).visit;
    render(now);
    watch();
    request = requestAnimationFrame(tick);
  }

  /** The art is asked for at the first walk, not before. */
  function prepare() {
    clearTimeout(turnTimer);
    clearTimeout(lookTimer);
    cancelLoad?.();
    cancelLoad = loadWalkSheets(avatarClass, variant, () => { if (request === undefined) render(performance.now()); });
  }

  function go() {
    prepare();
    if (request !== undefined) return;
    last = performance.now();
    began = last;
    request = requestAnimationFrame(tick);
  }

  function tap(event: MouseEvent) {
    // She answers a tap herself.
    if (mimiku.contains(event.target as Node) || !mayWalk()) return;
    const box = scene.getBoundingClientRect();
    const scale = box.width / layout[variant].width || 1;
    const wanted = { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale };
    path = planWalk(area, at, wanted);
    if (!path.length) turn(wanted.x - at.x, wanted.y - at.y);
    if (path.length && !isCalm()) return go();
    prepare();
    jump();
  }

  function press(event: KeyboardEvent) {
    const to = Object.hasOwn(keyDirections, event.code) ? keyDirections[event.code] : undefined;
    if (!to || event.altKey || event.ctrlKey || event.metaKey || !mayWalk()) return;
    // The page does not scroll as well.
    event.preventDefault();
    viewport.dataset.keys = "";
    path = [];
    if (isCalm()) {
      prepare();
      const next = stepWalk(area, at, to, (calmStep / 1000) * walkTiming.speed[variant]);
      turn(to.x, to.y);
      path = [next];
      return jump();
    }
    keys.add(event.code);
    go();
  }

  function release(event: KeyboardEvent) {
    if (keys.delete(event.code) && !isMoving() && request !== undefined) rest(true);
  }

  function leave() {
    delete viewport.dataset.keys;
    if (!keys.size) return;
    keys.clear();
    rest(true);
  }

  function visibility() {
    if (document.hidden) {
      if (request !== undefined) cancelAnimationFrame(request);
      request = undefined;
      keys.clear();
    } else if (path.length && request === undefined) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    } else if (pose === "walk") {
      rest(true);
    }
  }

  const listening = new AbortController();
  const passive = { signal: listening.signal, passive: true };
  viewport.addEventListener("click", tap, passive);
  viewport.addEventListener("keydown", press, { signal: listening.signal });
  viewport.addEventListener("blur", leave, passive);
  window.addEventListener("keyup", release, passive);
  document.addEventListener("visibilitychange", visibility, passive);
  render(0);

  return () => {
    listening.abort();
    if (request !== undefined) cancelAnimationFrame(request);
    if (pose === "walk") savePlace(variant, { x: Math.round(at.x), y: Math.round(at.y) });
    clearTimeout(turnTimer);
    clearTimeout(lookTimer);
    cancelLoad?.();
    delete viewport.dataset.keys;
    delete layer.dataset.walk;
  };
}
