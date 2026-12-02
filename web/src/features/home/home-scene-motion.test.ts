import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import type { AvatarClass } from "@/shared/avatar/avatar-classes";
import { avatarPlayback, homeAvatarMotion, homePlayback } from "./home-scene-motion";

// Phase Avatar motion, spec §4. Frames are read from each sheet's `--frame` writes on the fake clock.
type Segment = { frame: number; start: number; end: number };

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function sceneFor(variant: "desktop" | "phone", avatarClass: AvatarClass | null) {
  const scene = document.createElement("div");
  scene.dataset.homeScene = variant;
  for (const name of ["fire", "idle", "ledger", ...(avatarClass ? ["avatar"] : [])]) {
    const sheet = document.createElement("div");
    sheet.dataset.homeSheet = name;
    scene.append(sheet);
  }
  document.body.append(scene);
  const sheet = (name: string) => scene.querySelector<HTMLElement>(`[data-home-sheet="${name}"]`)!;
  return { scene, sheet };
}

/** Records every `--frame` write as segments; consecutive writes of the same frame merge. */
function recordFrames(sheet: HTMLElement) {
  const writes: { at: number; frame: number }[] = [];
  const setProperty = sheet.style.setProperty.bind(sheet.style);
  sheet.style.setProperty = (name: string, value: string | null, priority?: string) => {
    if (name === "--frame") writes.push({ at: performance.now(), frame: Number(value) });
    setProperty(name, value, priority);
  };
  return {
    writes,
    segments(until = performance.now()): Segment[] {
      const segments: Segment[] = [];
      for (const { at, frame } of writes) {
        let last = segments.at(-1);
        if (last && last.start === at) {
          segments.pop(); // replaced in the same instant, never on screen
          last = segments.at(-1);
        }
        if (last?.frame === frame) continue;
        if (last) last.end = at;
        segments.push({ frame, start: at, end: until });
      }
      return segments;
    },
  };
}

const runs = (segments: Segment[], frames: number[]) => {
  const out: Segment[][] = [];
  let current: Segment[] = [];
  for (const segment of segments) {
    if (frames.includes(segment.frame)) current.push(segment);
    else if (current.length) {
      out.push(current);
      current = [];
    }
  }
  if (current.length) out.push(current);
  return out;
};

const rafSlack = 17; // breath and feature frames advance on requestAnimationFrame (16 ms under fake timers)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function start(avatarClass: AvatarClass = "mage", variant: "desktop" | "phone" = "desktop", reduced = false) {
  const { scene, sheet } = sceneFor(variant, avatarClass);
  const avatar = recordFrames(sheet("avatar"));
  const mimiku = recordFrames(sheet("idle"));
  const playback = homePlayback("PERSONAL", null, avatarClass);
  playback.enter?.(false);
  const unload = playback.load(scene, variant);
  const stop = playback.play(scene, variant, reduced)!;
  return { scene, sheet, avatar, mimiku, playback, stop, unload };
}

describe("Home avatar idle and feature motion", () => {
  it("breathes on frames 0 and 1 at 320 ms each from a random first frame", () => {
    for (const [random, first] of [[0.1, 0], [0.9, 1]] as const) {
      vi.spyOn(Math, "random").mockReturnValue(random);
      const { avatar, stop } = start();
      vi.advanceTimersByTime(2900); // before the first blink (3000 + 3000 × random)
      const segments = avatar.segments();
      expect(segments[0].frame).toBe(first);
      expect(segments.every(({ frame }) => frame === 0 || frame === 1)).toBe(true);
      for (const [index, segment] of segments.slice(0, -1).entries()) {
        expect(segment.frame).toBe((first + index) % 2);
        expect(Math.abs(segment.end - segment.start - 320)).toBeLessThanOrEqual(rafSlack);
      }
      stop();
      vi.restoreAllMocks();
    }
  });

  it("keeps blinks, features and Mimiku's blinks apart over ten minutes", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(20261130));
    const { avatar, mimiku, stop } = start("bard", "desktop");
    const motion = homeAvatarMotion.desktop.bard;
    vi.advanceTimersByTime(10 * 60_000);
    const segments = avatar.segments();
    const blinks = segments.filter(({ frame }) => frame === avatarPlayback.blinkFrame);
    const features = runs(segments, motion.feature_frames);
    const mimikuBlinks = mimiku.segments().filter(({ frame }) => frame === timing.playback.idle.blink_frame);
    expect(blinks.length).toBeGreaterThan(80);
    expect(features.length).toBeGreaterThan(30);
    expect(mimikuBlinks.length).toBeGreaterThan(80);

    // Only the seven frames, and a blink or feature always starts from and returns to breathing.
    for (const [index, segment] of segments.entries()) {
      expect(segment.frame).toBeGreaterThanOrEqual(0);
      expect(segment.frame).toBeLessThan(motion.frames);
      if (segment.frame >= 2 && index > 0 && segments[index - 1].frame >= 2) {
        expect(segments[index - 1].frame >= 3 && segment.frame === segments[index - 1].frame + 1).toBe(true);
      }
    }
    for (const blink of blinks) expect(blink.end - blink.start).toBe(motion.frame_ms[2]);
    for (const run of features) {
      expect(run.map(({ frame }) => frame)).toEqual(motion.feature_frames);
      run.forEach((segment, index) => {
        expect(Math.abs(segment.end - segment.start - motion.frame_ms[motion.feature_frames[index]])).toBeLessThanOrEqual(rafSlack);
      });
    }

    // Blink every 3–6 s; a postponed blink waits for a feature (≤ 0.6 s) or for Mimiku (≤ 1.2 s).
    const blinkGaps = blinks.slice(1).map((blink, index) => blink.start - blinks[index].end);
    for (const gap of blinkGaps) {
      expect(gap).toBeGreaterThanOrEqual(3000);
      expect(gap).toBeLessThanOrEqual(6000 + 1200 + 600 + motion.frame_ms[0]);
    }
    expect(blinkGaps.filter((gap) => gap > 6000).length).toBeGreaterThan(0);
    // Feature every 9–16 s after the previous one ends; a pending blink adds at most 140 + 320 ms.
    const featureGaps = features.slice(1).map((run, index) => run[0].start - features[index].at(-1)!.end);
    for (const gap of featureGaps) {
      expect(gap).toBeGreaterThanOrEqual(9000);
      expect(gap).toBeLessThanOrEqual(16000 + motion.frame_ms[2] + motion.frame_ms[0] + rafSlack);
    }
    // Never with a blink: at least one blink here was held back until one breath frame after a feature.
    expect(blinks.some((blink) => features.some((run) => blink.start === run.at(-1)!.end + motion.frame_ms[0]))).toBe(true);
    // Never within 600 ms of Mimiku's blink (start to start).
    for (const blink of blinks) {
      for (const other of mimikuBlinks) {
        expect(Math.abs(blink.start - other.start)).toBeGreaterThanOrEqual(avatarPlayback.blinkSeparationMs);
      }
    }
    stop();
  });

  it("postpones a blink that would land within 600 ms of Mimiku's", () => {
    // random 0.5: avatar blink due at 4500 ms, Mimiku's blink also at 4500 ms.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { avatar, mimiku, stop } = start();
    vi.advanceTimersByTime(6000);
    const mimikuBlink = mimiku.segments().find(({ frame }) => frame === 2)!;
    const blink = avatar.segments().find(({ frame }) => frame === 2)!;
    expect(mimikuBlink.start).toBe(4500);
    expect(blink.start).toBe(4500 + 600);
    stop();
  });

  it.each(["ledger", "celebration", "chest", "carving"])("plays no feature while %s runs, but keeps breathing and blinking", (action) => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(7));
    const { scene, avatar, stop } = start("alchemist", "phone");
    scene.dataset[action] = "";
    vi.advanceTimersByTime(60_000);
    const segments = avatar.segments();
    expect(segments.some(({ frame }) => frame >= 3)).toBe(false);
    expect(segments.filter(({ frame }) => frame === 1).length).toBeGreaterThan(50);
    expect(segments.some(({ frame }) => frame === 2)).toBe(true);
    delete scene.dataset[action];
    vi.advanceTimersByTime(20_000);
    expect(avatar.segments().some(({ frame }) => frame >= 3)).toBe(true);
    stop();
  });

  it("cuts a running feature short when Mimiku's ledger starts", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(42));
    localStorage.setItem("mimic.home.latest-recorded.PERSONAL", "2026-11-01T00:00:00.000Z|a");
    const { scene, sheet } = sceneFor("desktop", "warrior");
    const avatar = recordFrames(sheet("avatar"));
    const playback = homePlayback("PERSONAL", "2026-11-30T00:00:00.000Z|b", "warrior");
    playback.enter?.(false);
    const stop = playback.play(scene, "desktop", false)!;
    while (!avatar.segments().some(({ frame }) => frame === 3)) vi.advanceTimersByTime(16);
    sheet("ledger").dataset.loaded = "";
    sheet("ledger").dispatchEvent(new Event("scene-sheet-loaded"));
    expect(scene.dataset.ledger).toBe("");
    expect(avatar.segments().at(-1)!.frame).toBe(0);
    vi.advanceTimersByTime(300);
    expect(avatar.segments().filter(({ frame }) => frame >= 3).map(({ frame }) => frame)).toEqual([3]);
    stop();
  });

  it("holds frame 0 under reduced motion", () => {
    const { avatar, sheet, stop } = start("ranger", "phone", true);
    vi.advanceTimersByTime(60_000);
    expect(new Set(avatar.writes.map(({ frame }) => frame))).toEqual(new Set([0]));
    expect(sheet("avatar").style.getPropertyValue("--frame")).toBe("0");
    stop();
  });

  it("stops everything and rests on frame 0 when playback stops (hidden page or pause)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.3);
    const { avatar, sheet, stop } = start("rogue");
    vi.advanceTimersByTime(5000);
    stop();
    const count = avatar.writes.length;
    expect(sheet("avatar").style.getPropertyValue("--frame")).toBe("0");
    vi.advanceTimersByTime(60_000);
    expect(avatar.writes.length).toBe(count);
  });

  it("loads only the chosen class's sheet for the active variant", () => {
    const sources: string[] = [];
    vi.stubGlobal("Image", class {
      onload: (() => void) | null = null;
      set src(value: string) { sources.push(value); }
    });
    const { scene } = sceneFor("phone", "cartographer");
    sceneFor("desktop", "cartographer");
    homePlayback("PERSONAL", null, "cartographer").load(scene, "phone");
    expect(sources.filter((source) => source.includes("/motion/avatar-"))).toEqual([
      "/pixel-ui/v1/motion/avatar-cartographer-phone.png",
    ]);
    const none = sceneFor("phone", null);
    sources.length = 0;
    homePlayback("PERSONAL", null, null).load(none.scene, "phone");
    expect(sources.some((source) => source.includes("/motion/avatar-"))).toBe(false);
  });
});

describe("milestone celebration primary exclusion (Phase milestones §5.1)", () => {
  const celebrate = (active: boolean) => {
    document.documentElement.toggleAttribute("data-primary-celebration", active);
    window.dispatchEvent(new CustomEvent("mimic:celebration", { detail: { active } }));
  };
  afterEach(() => document.documentElement.removeAttribute("data-primary-celebration"));

  it("holds Mimiku on idle frame 0 and stops class features while a celebration is open, then resumes", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(11));
    const { scene, avatar, mimiku, stop } = start("bard", "desktop");
    vi.advanceTimersByTime(5_000);
    celebrate(true);
    expect(scene.dataset.celebration).toBe("");
    expect(mimiku.writes.at(-1)!.frame).toBe(0);
    const mimikuWrites = mimiku.writes.length;
    const before = avatar.segments().length;
    vi.advanceTimersByTime(60_000);
    expect(mimiku.writes.length).toBe(mimikuWrites);
    const during = avatar.segments().slice(before);
    expect(during.some(({ frame }) => frame >= 3)).toBe(false);
    expect(during.some(({ frame }) => frame === 1)).toBe(true);
    celebrate(false);
    expect(scene.dataset.celebration).toBeUndefined();
    vi.advanceTimersByTime(20_000);
    expect(mimiku.writes.length).toBeGreaterThan(mimikuWrites);
    expect(avatar.segments().some(({ frame }) => frame >= 3)).toBe(true);
    stop();
  });

  it("starts held when a celebration is already open and lets a ledger wait for it", () => {
    vi.spyOn(Math, "random").mockImplementation(mulberry32(3));
    celebrate(true);
    localStorage.setItem("mimic.home.latest-recorded.PERSONAL", "2026-11-01T00:00:00.000Z|a");
    const { scene, sheet } = sceneFor("desktop", null);
    const mimiku = recordFrames(sheet("idle"));
    const ledger = recordFrames(sheet("ledger"));
    sheet("ledger").dataset.loaded = "";
    const playback = homePlayback("PERSONAL", "2026-11-30T00:00:00.000Z|b", null);
    playback.enter?.(false);
    const stop = playback.play(scene, "desktop", false)!;
    vi.advanceTimersByTime(10_000);
    expect(scene.dataset.ledger).toBeUndefined();
    expect(ledger.writes).toEqual([]);
    expect(mimiku.writes.every(({ frame }) => frame === 0)).toBe(true);
    const ended = vi.fn();
    window.addEventListener("mimic:home-primary-end", ended);
    celebrate(false);
    expect(scene.dataset.ledger).toBe("");
    vi.advanceTimersByTime(1_000);
    expect(scene.dataset.ledger).toBeUndefined();
    expect(ended).toHaveBeenCalledTimes(1);
    window.removeEventListener("mimic:home-primary-end", ended);
    stop();
  });
});
