/**
 * What Mimiku does, as pure functions: `stepBuddy` takes an event and gives the next state, `viewBuddy` says what to
 * draw at a moment, `nextBuddyTime` when the picture or the state changes next. No timer, DOM or clock in here.
 * Times are milliseconds on one clock (`performance.now()`), lengths are CSS pixels, which are also native art pixels.
 */

export type Side = "left" | "right";
/** Where Mimiku lives: a side, and how far down its range (0 top, 1 bottom). */
export type BuddyPlace = { side: Side; ratio: number };
export type Point = { x: number; y: number };

export type BuddyLayout = {
  /** The window without its scrollbar. */
  width: number;
  height: number;
  /** Mimiku's box. */
  size: { width: number; height: number };
  /** Middle between the eyes, from the box's top left corner. */
  eyes: Point;
  /** The left edge of the box at each side, and the range of its top edge. */
  x: Record<Side, number>;
  top: number;
  bottom: Record<Side, number>;
  /** The left side is the desktop menu, where Mimiku covers no content. */
  menu: boolean;
};

/** Eight directions and the middle, row by row as in `eyes.json`. */
export const lookNames = [
  "up-left", "up", "up-right", "left", "center", "right", "down-left", "down", "down-right",
] as const;
export const lookCenter = 4;

type MoodName = "happy" | "peekaboo" | "recorded" | "shake" | "concerned" | "startled";
type Mood = { name: MoodName; from: number; until: number };
/** `woke`: this press ended a sleep. */
type Press = { id: number; at: number; start: Point; grab: Point; dragging: boolean; woke: boolean };
/** A new object for every sentence: something of the page at a tap, or that a record is saved. */
export type Said = { about: "page" | "saved" };
type Slide = { from: Point; at: number; peek: boolean };

export type BuddyState = {
  layout: BuddyLayout;
  place: BuddyPlace;
  /** Behind the edge of the screen on its side, with part of the head showing. */
  peeking: boolean;
  /** Reduced motion or paused scenes: the expression changes, nothing moves. */
  calm: boolean;
  /** Out of sight for a moment: a dialog, the keyboard or the record animation. */
  covered: boolean;
  press: Press | null;
  /** Top left corner while it is being dragged. */
  drag: Point | null;
  slide: Slide | null;
  mood: Mood | null;
  /** The last sentence, unless something has cut it off. How long it shows is not kept here. */
  said: Said | null;
  look: { index: number; until: number } | null;
  asleep: boolean;
  activeAt: number;
  blinkAt: number;
  taps: number[];
  /** A saved record waits for its own animation: from here on Mimiku may cheer. */
  cheerAt: number | null;
};

export type BuddyEvent =
  | { type: "tick" }
  /** `on`: the pointer is on Mimiku. */
  | { type: "down"; on: boolean; id: number; point: Point }
  | { type: "move"; id: number; point: Point }
  | { type: "up"; id: number; point: Point }
  | { type: "cancel"; id: number }
  /** A mouse moving over the page. */
  | { type: "hover"; point: Point }
  /** Typing or scrolling: keeps Mimiku awake, does not wake it. */
  | { type: "activity" }
  | { type: "recorded" }
  | { type: "cover"; covered: boolean }
  | { type: "layout"; layout: BuddyLayout }
  | { type: "calm"; calm: boolean };

export type BuddyFace =
  | { sheet: "look"; look: number }
  | { sheet: "blink" | "concerned" | "held" | "sleep" }
  | { sheet: "happy"; frame: 0 | 1 };

export type BuddyView = {
  x: number;
  y: number;
  face: BuddyFace;
  /** Shown to tests and to CSS. */
  pose: "idle" | "held" | "sliding" | "peeking" | "sleep" | MoodName;
  /** The side of the head on which the two dots of a sleeping Mimiku float. */
  dots: Side | null;
};

export const buddyTiming = {
  blinkEvery: [2600, 5800],
  blink: 130,
  bob: 600,
  look: 1600,
  happy: 1200,
  happyFrame: 200,
  tripleTap: 700,
  shake: 700,
  shakeStep: 60,
  dragStep: 90,
  slide: 280,
  slideSteps: 5,
  concerned: 450,
  peekaboo: 700,
  sleepAfter: 15_000,
  startled: 350,
  recorded: 1600,
  /** The record animation may wait this long for its art (`loadTimeout` of the companion) before it is certain not to play. */
  recordWait: 650,
  tapMax: 400,
  jumpStep: 45,
} as const;
const dragThreshold = 6;
/** How much of the width stays in view while peeking. */
const peekShown = 0.4;
/** A finger cannot leave the screen, so reaching the very edge counts as pulling Mimiku out. */
const edgeReach = 4;
/** Nearer than this to the eyes there is no direction to look in. */
const lookDead = 12;

// Whole pixels, one entry every `jumpStep`.
const hop = [-3, -6, -9, -10, -9, -6, -3];
const cheer = [-4, -8, -12, -14, -14, -11, -6, 0, -3, -5, -6, -5, -3];

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(Math.max(min, max), value));

function place(layout: BuddyLayout, { side, ratio }: BuddyPlace, peeking: boolean): Point {
  const y = Math.round(layout.top + ratio * Math.max(0, layout.bottom[side] - layout.top));
  if (!peeking) return { x: layout.x[side], y };
  const shown = Math.round(layout.size.width * peekShown);
  return { x: side === "left" ? shown - layout.size.width : layout.width - shown, y };
}

/** Where it stands or slides to, without the movements of the body. */
export const standing = (state: BuddyState): Point => place(state.layout, state.place, state.peeking);

function position(state: BuddyState, now: number): Point {
  if (state.drag) return state.drag;
  const target = place(state.layout, state.place, state.peeking);
  if (!state.slide) return target;
  const { slide, slideSteps } = buddyTiming;
  const done = clamp(Math.floor(((now - state.slide.at) / slide) * slideSteps) / slideSteps, 0, 1);
  const between = (from: number, to: number) => Math.round(from + (to - from) * done);
  return { x: between(state.slide.from.x, target.x), y: between(state.slide.from.y, target.y) };
}

/** Which of the eight directions a point at this distance from the eyes is in. */
export function lookDirection(dx: number, dy: number): number {
  if (Math.hypot(dx, dy) < lookDead) return lookCenter;
  const octant = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
  return [5, 8, 7, 6, 3, 0, 1, 2][octant];
}

function lookAt(state: BuddyState, point: Point, now: number): number {
  const { x, y } = position(state, now);
  return lookDirection(point.x - (x + state.layout.eyes.x), point.y - (y + state.layout.eyes.y));
}

/** The next blink. It falls on a beat of the body where it can, so that one timer does for both. */
function planBlink(now: number, random: number, calm: boolean): number {
  const [min, max] = buddyTiming.blinkEvery;
  const at = now + min + random * (max - min);
  if (calm) return at;
  const beat = Math.round(at / buddyTiming.bob) * buddyTiming.bob;
  return beat < now + min ? beat + buddyTiming.bob : beat > now + max ? beat - buddyTiming.bob : beat;
}

export function createBuddy(
  { layout, place: home, calm, now, random }: { layout: BuddyLayout; place: BuddyPlace; calm: boolean; now: number; random: number },
): BuddyState {
  return {
    layout, place: home, calm, peeking: false, covered: false, press: null, drag: null, slide: null, mood: null, said: null, look: null,
    asleep: false, activeAt: now, blinkAt: planBlink(now, random, calm), taps: [], cheerAt: null,
  };
}

const mood = (name: MoodName, now: number, length: number): Mood => ({ name, from: now, until: now + length });
const resting = (state: BuddyState) => !state.press?.dragging && !state.slide && !state.mood && !state.asleep;

/** Everything that happens because time has passed. */
function settle(state: BuddyState, now: number, random: number): BuddyState {
  let next = state;
  if (next.slide && now >= next.slide.at + buddyTiming.slide) {
    const landed = next.slide.at + buddyTiming.slide;
    next = { ...next, slide: null, mood: next.slide.peek ? next.mood : next.mood ?? mood("concerned", landed, buddyTiming.concerned) };
  }
  if (next.mood && now >= next.mood.until) next = { ...next, mood: null };
  if (next.look && now >= next.look.until) next = { ...next, look: null };
  if (next.cheerAt !== null && now >= next.cheerAt && !next.covered && !next.press && !next.slide) {
    next = {
      ...next, cheerAt: null, asleep: false, activeAt: now, look: null, mood: mood("recorded", now, buddyTiming.recorded), said: { about: "saved" },
    };
  }
  if (resting(next) && !next.peeking && !next.press && !next.covered && now >= next.activeAt + buddyTiming.sleepAfter) {
    next = { ...next, asleep: true, look: null };
  }
  if (now >= next.blinkAt + buddyTiming.blink) next = { ...next, blinkAt: planBlink(now, random, next.calm) };
  return next;
}

/** Lets go of a drag: to the nearest side, or behind it when more than half is out of the window. */
function release(state: BuddyState, now: number, pointer: Point | null): BuddyState {
  const from = state.drag!;
  const { layout } = state;
  const middle = from.x + layout.size.width / 2;
  const side: Side = middle < layout.width / 2 ? "left" : "right";
  const out = middle < 0 || middle > layout.width
    || (pointer !== null && (pointer.x <= edgeReach || pointer.x >= layout.width - 1 - edgeReach));
  const range = Math.max(0, layout.bottom[side] - layout.top);
  const ratio = range ? (clamp(from.y, layout.top, layout.bottom[side]) - layout.top) / range : 1;
  const settled = { ...state, press: null, drag: null, place: { side, ratio }, peeking: out };
  if (!state.calm) return { ...settled, slide: { from, at: now, peek: out } };
  return out ? settled : { ...settled, mood: mood("concerned", now, buddyTiming.concerned) };
}

function tapped(state: BuddyState, now: number): BuddyState {
  // Coming out from behind the edge is an answer of its own: nothing is said.
  if (state.peeking) {
    const slide = state.calm ? null : { from: position(state, now), at: now, peek: true };
    return { ...state, peeking: false, slide, taps: [], look: null, mood: mood("peekaboo", now, buddyTiming.peekaboo) };
  }
  const taps = [...state.taps.filter((at) => now - at < buddyTiming.tripleTap), now];
  const said: Said = { about: "page" };
  return taps.length >= 3
    ? { ...state, said, taps: [], look: null, mood: mood("shake", now, buddyTiming.shake) }
    : { ...state, said, taps, look: null, mood: mood("happy", now, buddyTiming.happy) };
}

export function stepBuddy(before: BuddyState, event: BuddyEvent, now: number, random: number): BuddyState {
  const state = settle(before, now, random);
  switch (event.type) {
    case "tick":
      return state;
    case "down": {
      if (state.press) return state;
      const woken = state.asleep
        ? { ...state, asleep: false, mood: mood("startled", now, buddyTiming.startled) }
        : state;
      const awake = { ...woken, activeAt: now };
      if (!event.on) {
        // Woken up, Mimiku is startled first and looks afterwards.
        const seen = awake.mood?.name === "startled" ? awake.mood.until : now;
        return { ...awake, look: { index: lookAt(state, event.point, now), until: seen + buddyTiming.look } };
      }
      const at = position(state, now);
      return { ...awake, press: { id: event.id, at: now, start: event.point, grab: { x: event.point.x - at.x, y: event.point.y - at.y }, dragging: false, woke: state.asleep } };
    }
    case "move": {
      const { press, layout } = state;
      if (!press || press.id !== event.id) return state;
      if (!press.dragging && Math.hypot(event.point.x - press.start.x, event.point.y - press.start.y) <= dragThreshold) return state;
      const shown = Math.round(layout.size.width * peekShown);
      return {
        ...state, activeAt: now, slide: null, mood: null, said: null, look: null, taps: [], press: { ...press, dragging: true },
        drag: {
          x: Math.round(clamp(event.point.x - press.grab.x, shown - layout.size.width, layout.width - shown)),
          y: Math.round(clamp(event.point.y - press.grab.y, layout.top, Math.max(layout.bottom.left, layout.bottom.right))),
        },
      };
    }
    case "up": {
      const { press } = state;
      if (!press || press.id !== event.id) return state;
      const active = { ...state, activeAt: now };
      if (press.dragging) return release(active, now, event.point);
      const lifted = { ...active, press: null };
      // A tap that wakes Mimiku does only that.
      return now - press.at < buddyTiming.tapMax && !press.woke ? tapped(lifted, now) : lifted;
    }
    case "cancel": {
      const { press } = state;
      if (!press || press.id !== event.id) return state;
      return press.dragging ? release({ ...state, activeAt: now }, now, null) : { ...state, press: null };
    }
    case "hover":
      if (state.asleep || state.press) return state;
      return { ...state, activeAt: now, look: { index: lookAt(state, event.point, now), until: now + buddyTiming.look } };
    case "activity":
      return state.asleep ? state : { ...state, activeAt: now };
    case "recorded":
      return { ...state, cheerAt: now + buddyTiming.recordWait };
    case "cover": {
      if (event.covered === state.covered) return state;
      const still = state.drag ? release(state, now, null) : state;
      return settle({ ...still, covered: event.covered, press: null, slide: null, mood: null, said: null, look: null, activeAt: now }, now, random);
    }
    case "layout":
      return { ...state, layout: event.layout, slide: null };
    case "calm":
      return { ...state, calm: event.calm, slide: null, blinkAt: planBlink(now, random, event.calm) };
  }
}

const cycle = (now: number, from: number, length: number) => Math.floor((now - from) / length);
const blinking = (state: BuddyState, now: number) => resting(state) && now >= state.blinkAt && now < state.blinkAt + buddyTiming.blink;

/** How far the drawing stands from its place, in whole pixels. */
function sway(state: BuddyState, now: number): Point {
  if (state.calm || state.slide || state.asleep) return { x: 0, y: 0 };
  const odd = (from: number, length: number) => cycle(now, from, length) % 2 !== 0;
  if (state.press?.dragging) return { x: odd(state.press.at, buddyTiming.dragStep) ? 1 : -1, y: 0 };
  if (state.mood?.name === "shake") return { x: odd(state.mood.from, buddyTiming.shakeStep) ? 2 : -2, y: 0 };
  if (state.mood?.name === "happy" || state.mood?.name === "recorded") {
    const jump = state.mood.name === "happy" ? hop : cheer;
    return { x: 0, y: jump[cycle(now, state.mood.from, buddyTiming.jumpStep)] ?? 0 };
  }
  return { x: 0, y: odd(0, buddyTiming.bob) ? -1 : 0 };
}

function face(state: BuddyState, now: number): BuddyFace {
  if (state.press?.dragging) return { sheet: "held" };
  switch (state.mood?.name) {
    case "happy":
    case "peekaboo":
    case "recorded":
      // Frame 1 is frame 0 drawn a little higher, so it is a movement.
      return { sheet: "happy", frame: !state.calm && cycle(now, state.mood.from, buddyTiming.happyFrame) % 2 ? 1 : 0 };
    case "shake":
      return { sheet: "happy", frame: 0 };
    case "concerned":
    case "startled":
      return { sheet: "concerned" };
  }
  if (state.asleep) return { sheet: "sleep" };
  if (blinking(state, now)) return { sheet: "blink" };
  return { sheet: "look", look: state.look?.index ?? lookCenter };
}

export function viewBuddy(state: BuddyState, now: number): BuddyView {
  const at = position(state, now);
  const by = sway(state, now);
  const pose = state.press?.dragging ? "held" : state.mood ? state.mood.name : state.slide ? "sliding"
    : state.asleep ? "sleep" : state.peeking ? "peeking" : "idle";
  return {
    x: at.x + by.x,
    y: at.y + by.y,
    face: face(state, now),
    pose,
    dots: pose === "sleep" && !state.calm ? (state.place.side === "left" ? "right" : "left") : null,
  };
}

/** When something changes without an event. Null while Mimiku is out of sight. */
export function nextBuddyTime(state: BuddyState, now: number): number | null {
  if (state.covered) return null;
  const times: number[] = [];
  const beat = (from: number, length: number) => times.push(from + (cycle(now, from, length) + 1) * length);
  const { calm, slide, mood: feeling } = state;
  if (state.cheerAt !== null && !state.press) times.push(state.cheerAt);
  if (slide) beat(slide.at, buddyTiming.slide / buddyTiming.slideSteps);
  if (state.press?.dragging) {
    if (!calm) beat(state.press.at, buddyTiming.dragStep);
  } else if (feeling) {
    times.push(feeling.until);
    if (!calm) {
      if (feeling.name === "shake") beat(feeling.from, buddyTiming.shakeStep);
      else if (feeling.name === "concerned" || feeling.name === "startled") beat(0, buddyTiming.bob);
      else beat(feeling.from, buddyTiming.happyFrame);
      const jump = feeling.name === "happy" ? hop : feeling.name === "recorded" ? cheer : null;
      if (jump && cycle(now, feeling.from, buddyTiming.jumpStep) < jump.length) beat(feeling.from, buddyTiming.jumpStep);
    }
  } else if (!state.asleep && !slide) {
    if (!calm) beat(0, buddyTiming.bob);
    times.push(now < state.blinkAt ? state.blinkAt : state.blinkAt + buddyTiming.blink);
    if (state.look) times.push(state.look.until);
    if (!state.peeking && !state.press) times.push(state.activeAt + buddyTiming.sleepAfter);
  }
  const later = times.filter((time) => time > now);
  return later.length ? Math.min(...later) : times.length ? now : null;
}

/**
 * Room the end of a page needs so that Mimiku covers nothing there, from the bottom of the window. Only where Mimiku
 * stands in the content, and so low that its feet are in the strip a page leaves free (`strip`) anyway.
 */
export function buddyClearance({ layout, place: at }: Pick<BuddyState, "layout" | "place">, strip: number, gap: number): number {
  if (layout.menu && at.side === "left") return 0;
  const { y } = place(layout, at, false);
  if (layout.height - (y + layout.size.height) >= strip) return 0;
  return layout.height - y + gap;
}
