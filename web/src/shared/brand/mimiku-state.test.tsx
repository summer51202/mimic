import { readFileSync } from "node:fs";
import path from "node:path";

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import timing from "../../../public/pixel-ui/v1/motion/motion-timing.json";
import { MimikuState, mimikuNativeSize, mimikuStateSource, type MimikuStateName } from "./mimiku-state";

// Phase Mimiku states, spec §4.
const idle = timing.playback.idle;

function mockMedia(matches: (query: string) => boolean) {
  const listeners = new Map<string, Set<() => void>>();
  const media = (query: string) => ({
    get matches() { return matches(query); },
    media: query,
    addEventListener: (_: string, listener: () => void) => {
      if (!listeners.has(query)) listeners.set(query, new Set());
      listeners.get(query)!.add(listener);
    },
    removeEventListener: (_: string, listener: () => void) => listeners.get(query)?.delete(listener),
  });
  vi.stubGlobal("matchMedia", vi.fn(media));
  window.matchMedia = media as unknown as typeof window.matchMedia;
  return { fire: (query: string) => listeners.get(query)?.forEach((listener) => listener()) };
}

/** Every `--frame` written on the image, with the fake-clock time. */
function recordFrames(image: HTMLElement) {
  const writes: { at: number; frame: number }[] = [];
  const setProperty = image.style.setProperty.bind(image.style);
  image.style.setProperty = (name: string, value: string | null, priority?: string) => {
    if (name === "--frame") writes.push({ at: performance.now(), frame: Number(value) });
    setProperty(name, value, priority);
  };
  return writes;
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("MimikuState", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setHidden(false);
    // @ts-expect-error jsdom has no matchMedia; tests add one.
    delete window.matchMedia;
  });

  it.each(["serious", "reminder", "concerned", "working"] as const)("draws the static %s art per variant at integer scale", (state) => {
    const { container } = render(<MimikuState label="咪咪庫" state={state} sizes={[
      { media: "(max-width: 720px)", variant: "desktop", scale: 1 },
      { variant: "phone", scale: 2 },
    ]} />);
    const source = container.querySelector("source")!;
    expect(source).toHaveAttribute("media", "(max-width: 720px)");
    expect(source).toHaveAttribute("srcset", `/pixel-ui/v1/mimiku/state-${state}-desktop.png`);
    expect([source.getAttribute("width"), source.getAttribute("height")]).toEqual(["118", "123"]);
    const image = screen.getByRole("img", { name: "咪咪庫" });
    expect(image).toHaveAttribute("src", `/pixel-ui/v1/mimiku/state-${state}-phone.png`);
    expect([image.getAttribute("width"), image.getAttribute("height")]).toEqual(["192", "200"]);
    expect(image).not.toHaveAttribute("data-frames");
  });

  it("uses the Home idle sheet for idle, one native frame wide", () => {
    render(<MimikuState label="咪咪庫" state="idle" sizes={[{ variant: "desktop", scale: 2 }]} />);
    const image = screen.getByRole("img", { name: "咪咪庫" });
    expect(image).toHaveAttribute("src", `/pixel-ui/v1/${timing.variants.desktop.idle.asset_id}`);
    expect(image).toHaveAttribute("data-frames", "3");
    expect([image.getAttribute("width"), image.getAttribute("height")]).toEqual([
      String(mimikuNativeSize.desktop.width * 2), String(mimikuNativeSize.desktop.height * 2),
    ]);
  });

  it("keeps the approved runtime paths", () => {
    const paths = (["serious", "reminder", "concerned", "working"] as MimikuStateName[])
      .flatMap((state) => (["desktop", "phone"] as const).map((variant) => mimikuStateSource(state, variant)));
    expect(paths).toContain("/pixel-ui/v1/mimiku/state-concerned-phone.png");
    expect(mimikuStateSource("idle", "phone")).toBe("/pixel-ui/v1/motion/mimiku-idle-phone.png");
  });

  it("breathes on frames 0–1 and blinks on frame 2 every 3–6 seconds, like Home", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    mockMedia(() => false);
    render(<MimikuState label="咪咪庫" state="idle" sizes={[{ variant: "desktop", scale: 1 }]} />);
    const image = screen.getByRole("img");
    const writes = recordFrames(image);
    act(() => { vi.advanceTimersByTime(20_000); });
    const frames = new Set(writes.map(({ frame }) => frame));
    expect(frames).toEqual(new Set([0, 1, 2]));
    const blinks = writes.filter(({ frame }) => frame === idle.blink_frame);
    expect(blinks.length).toBeGreaterThanOrEqual(4);
    const [min] = idle.blink_interval_ms;
    const { frame_ms } = timing.variants.desktop.idle;
    for (let i = 1; i < blinks.length; i++) {
      expect(blinks[i].at - blinks[i - 1].at).toBeGreaterThanOrEqual(min + frame_ms[idle.blink_frame]);
    }
    // Each blink lasts its frame and returns to breathing.
    const afterBlink = writes[writes.indexOf(blinks[0]) + 1];
    expect(afterBlink.frame).toBe(0);
    expect(afterBlink.at - blinks[0].at).toBeGreaterThanOrEqual(frame_ms[idle.blink_frame]);
  });

  it("holds frame 0 under reduced motion", () => {
    mockMedia((query) => query === "(prefers-reduced-motion: reduce)");
    render(<MimikuState label="咪咪庫" state="idle" sizes={[{ variant: "phone", scale: 1 }]} />);
    const image = screen.getByRole("img");
    const writes = recordFrames(image);
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(writes.every(({ frame }) => frame === 0)).toBe(true);
    expect(image.style.getPropertyValue("--frame")).toBe("0");
  });

  it("stops on a hidden page at frame 0 and resumes when visible", () => {
    mockMedia(() => false);
    render(<MimikuState label="咪咪庫" state="idle" sizes={[{ variant: "phone", scale: 1 }]} />);
    const image = screen.getByRole("img");
    const writes = recordFrames(image);
    act(() => { setHidden(true); });
    expect(image.style.getPropertyValue("--frame")).toBe("0");
    const hiddenAt = writes.length;
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(writes.length).toBe(hiddenAt);
    act(() => { setHidden(false); vi.advanceTimersByTime(2_000); });
    expect(new Set(writes.slice(hiddenAt).map(({ frame }) => frame))).toEqual(new Set([0, 1]));
  });

  it("keeps <source> out of the parent's grid or flex layout", () => {
    // The picture is display: contents, so a rendered <source> would take a grid cell (Features hero).
    const css = readFileSync(path.join(process.cwd(), "src/shared/brand/mimiku-state.module.css"), "utf8");
    expect(css).toMatch(/\.picture\s*\{[^}]*display:\s*contents/);
    expect(css).toMatch(/\.picture > source\s*\{[^}]*display:\s*none/);
    // Nothing may clip or shrink the integer-scaled canvas.
    expect(css).not.toMatch(/overflow|clip-path|mask/);
    expect(css).toMatch(/\.image\s*\{[^}]*max-width:\s*none/);
  });

  it("does not animate static states", () => {
    mockMedia(() => false);
    render(<MimikuState label="咪咪庫" state="serious" sizes={[{ variant: "phone", scale: 1 }]} />);
    const writes = recordFrames(screen.getByRole("img"));
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(writes).toEqual([]);
  });
});
