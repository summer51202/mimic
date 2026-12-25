import { act, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import eyes from "../../../public/pixel-ui/v1/mimiku/home/eyes.json";
import type { AvatarClass } from "@/shared/avatar/avatar-classes";
import { setBuddyShown } from "@/shared/buddy/buddy-settings";
import { lookNames } from "@/shared/buddy/buddy-state";
import * as versioned from "@/shared/pwa/versioned-asset";
import { pauseKey } from "@/shared/scene/use-scene-motion";
import { render } from "@/test/render-with-intl";
import { setCelebrationActive } from "../milestones/milestone-signal";
import { HomePage } from "./home-page";

const data = { context: { kind: "PERSONAL" as const }, generated_at: "2026-09-12T00:00:00.000Z", task_count: 2, cards: [] };
let images: { src: string; onload: (() => void) | null }[] = [];
let reduced = false;
const settle = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  images = [];
  reduced = false;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query.includes("reduced-motion") && reduced; }, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
  vi.stubGlobal("Image", class {
    onload: (() => void) | null = null;
    #src = "";
    get src() { return this.#src; }
    set src(value: string) { this.#src = value; images.push(this); queueMicrotask(() => this.onload?.()); }
  });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1]))));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:look", revokeObjectURL: () => {} }));
  vi.spyOn(versioned, "sha256Of").mockResolvedValue(eyes.images["mimiku/home/lookbase-phone.png"]);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return { canvas: this, clearRect: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn() } as never;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const variant = this.dataset.homeScene as "desktop" | "phone" | undefined;
    const { width, height } = variant ? layout[variant] : { width: 0, height: 0 };
    return { x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}) };
  });
});
afterEach(() => {
  cleanup();
  setCelebrationActive(false);
  setBuddyShown(true);
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function show(avatarClass: AvatarClass | null = "mage", variant: "desktop" | "phone" = "phone") {
  const { container, unmount } = render(<HomePage avatar={{ avatarClass, prompt: false }} data={data} groups={[]} openQuick={false} />);
  const viewport = container.querySelector<HTMLElement>(`[data-home-viewport="${variant}"]`)!;
  const scene = viewport.querySelector<HTMLElement>("[data-home-scene]")!;
  const layer = (id: string) => scene.querySelector<HTMLElement>(`[data-layer="${id}"]`)!;
  const slot = layout[variant].avatarSlots.mage;
  return {
    container, unmount, viewport, scene, layer,
    tap: (clientX: number, clientY: number) => fireEvent.click(scene, { clientX, clientY }),
    feet: () => [
      Number(layer("avatar").style.getPropertyValue("--layer-x")) + slot.ground[0] - slot.x,
      Number(layer("avatar").style.getPropertyValue("--layer-y")) + slot.ground[1] - slot.y,
    ],
    pose: () => `${layer("avatar").dataset.walk ?? "idle"}${layer("avatar").dataset.walk && layer("avatar").hasAttribute("data-mirrored") ? " mirrored" : ""}`,
    look: () => { const at = layer("mimiku").dataset.looking; return at === undefined ? null : lookNames[Number(at)]; },
    speech: () => container.querySelector("[data-mimiku-speech]")!.textContent,
  };
}
const walkImages = () => images.filter(({ src }) => src.includes("motion/walk/"));

it("asks for nothing before the first walk, and then for one class and scene, once", async () => {
  const home = show("rogue");
  await settle(1000);
  expect(walkImages()).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
  home.tap(60, 400);
  await settle(2000);
  home.tap(120, 400);
  await settle(2000);
  expect(walkImages().map(({ src }) => src.replace(/^.*\/|\?.*$/g, "")).sort()).toEqual(
    ["stand-side", "stand-up", "walk-down", "walk-side", "walk-up"].map((pose) => `rogue-${pose}-phone.png`));
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("walks to a tap at 80 pixels a second in whole pixels, and stands before it turns round", async () => {
  const home = show();
  expect(home.feet()).toEqual([96, 366]);
  home.tap(56, 366);
  await settle(250);
  const [x, y] = home.feet();
  expect(x).toBeGreaterThanOrEqual(75);
  expect(x).toBeLessThanOrEqual(79);
  expect(Number.isInteger(x)).toBe(true);
  expect(y).toBe(366);
  expect(home.pose()).toBe("walk-side mirrored");
  await settle(400);
  expect(home.feet()).toEqual([56, 366]);
  expect(home.pose()).toBe("stand-side mirrored");
  await settle(3000);
  expect(home.pose()).toBe("stand-side mirrored");
  await settle(1000);
  expect(home.pose()).toBe("idle");
});

it("shows its back on the way up, its idle animation after the way down, and stands in the right depth", async () => {
  const home = show();
  home.tap(100, 310);
  await settle(300);
  expect(home.pose()).toBe("walk-up");
  await settle(1000);
  expect(home.pose()).toBe("stand-up");
  expect(home.layer("avatar").style.zIndex).toBe("310");
  home.tap(100, 420);
  await settle(300);
  expect(home.pose()).toBe("walk-down");
  await settle(2000);
  expect(home.pose()).toBe("idle");
  expect(home.layer("avatar").style.zIndex).toBe("420");
});

it("runs no animation frame of its own while it stands", async () => {
  // The breathing of the idle animations asks for frames as well: stop them.
  localStorage.setItem(pauseKey, "true");
  const still = show();
  const frames = vi.spyOn(window, "requestAnimationFrame");
  await settle(500);
  expect(frames).not.toHaveBeenCalled();
  localStorage.removeItem(pauseKey);
  still.tap(56, 366);
  await settle(200);
  expect(frames).toHaveBeenCalled();
  await settle(1000);
  frames.mockClear();
  await settle(6000);
  expect(frames).not.toHaveBeenCalled();
});

it("takes another way at a tap on the road", async () => {
  const home = show();
  home.tap(56, 366);
  await settle(200);
  home.tap(96, 420);
  await settle(3000);
  expect(home.feet()).toEqual([96, 420]);
});

it("is at the destination at once with reduced motion or paused scenes, facing the way it went", async () => {
  reduced = true;
  const home = show();
  home.tap(56, 380);
  expect(home.feet()).toEqual([56, 380]);
  await settle();
  expect(home.pose()).toBe("stand-side mirrored");
  cleanup();
  reduced = false;
  localStorage.setItem(pauseKey, "true");
  const paused = show();
  paused.tap(100, 310);
  expect(paused.feet()).toEqual([100, 310]);
  await settle();
  expect(paused.pose()).toBe("stand-up");
});

it("does not walk under a dialog, during the record animation or a celebration, and stops for them", async () => {
  const home = show();
  const dialog = document.createElement("dialog");
  document.body.append(dialog);
  const obstacles = [
    [() => dialog.setAttribute("open", ""), () => dialog.removeAttribute("open")],
    [() => { home.scene.dataset.ledger = ""; }, () => { delete home.scene.dataset.ledger; }],
    [() => setCelebrationActive(true), () => setCelebrationActive(false)],
  ];
  for (const [begin, end] of obstacles) {
    begin();
    home.tap(56, 366);
    await settle(1000);
    expect(home.feet()).toEqual([96, 366]);
    end();
  }
  home.tap(56, 366);
  await settle(200);
  dialog.setAttribute("open", "");
  await settle(50);
  const stopped = home.feet();
  dialog.removeAttribute("open");
  await settle(1000);
  expect(home.feet()).toEqual(stopped);
  expect(stopped[0]).toBeGreaterThan(60);
  dialog.remove();
});

it("does not walk without a class, and gives the keyboard nothing to stop at", async () => {
  const { container } = render(<HomePage avatar={{ avatarClass: null, prompt: false }} data={data} groups={[]} openQuick={false} />);
  expect(container.querySelector("[data-home-viewport][tabindex]")).toBeNull();
  fireEvent.click(container.querySelector('[data-home-scene="phone"]')!, { clientX: 60, clientY: 400 });
  await settle(1000);
  expect(localStorage.getItem("mimic.home.walk")).toBeNull();
  expect(walkImages()).toEqual([]);
});

it("stands where it was after a reload", async () => {
  const home = show();
  home.tap(60, 410);
  await settle(3000);
  home.unmount();
  expect(show().feet()).toEqual([60, 410]);
});

it("walks with the arrow keys and WASD only while the desktop scene has the focus", async () => {
  const home = show("mage", "desktop");
  const { viewport } = home;
  expect(viewport.tabIndex).toBe(0);
  expect(home.scene).toHaveAttribute("aria-hidden", "true");
  expect(home.container.querySelector('[data-home-viewport="phone"][tabindex]')).toBeNull();
  const press = (target: HTMLElement, code: string, more = {}) => fireEvent.keyDown(target, { code, ...more });
  const field = document.createElement("input");
  document.body.append(field);
  field.focus();
  expect(press(field, "ArrowLeft")).toBe(true);
  expect(press(document.body, "ArrowLeft")).toBe(true);
  await settle(300);
  expect(home.feet()).toEqual([390, 366]);
  field.remove();
  act(() => viewport.focus());
  // Not prevented: the browser's own shortcuts and every other key.
  expect(press(viewport, "ArrowLeft", { altKey: true })).toBe(true);
  expect(press(viewport, "Tab")).toBe(true);
  expect(press(viewport, "ArrowLeft")).toBe(false);
  await settle(500);
  expect(home.pose()).toBe("walk-side mirrored");
  fireEvent.keyUp(viewport, { code: "ArrowLeft" });
  const [x] = home.feet();
  expect(x).toBeGreaterThan(330);
  expect(x).toBeLessThan(340);
  await settle(1000);
  expect(home.feet()).toEqual([x, 366]);
  expect(press(viewport, "KeyS")).toBe(false);
  await settle(200);
  expect(home.feet()[1]).toBeGreaterThan(380);
  act(() => viewport.blur());
  const [, y] = home.feet();
  await settle(500);
  expect(home.feet()).toEqual([x, y]);
});

it("is watched by Mimiku while it walks and 1.6 seconds longer", async () => {
  const home = show();
  await settle(100);
  expect(home.look()).toBeNull();
  home.tap(56, 366);
  await settle(200);
  expect(home.look()).toBe("left");
  await settle(500);
  expect(home.pose()).toBe("stand-side mirrored");
  expect(home.look()).toBe("left");
  await settle(1000);
  expect(home.look()).toBe("left");
  await settle(700);
  expect(home.look()).toBeNull();
});

it("never draws pupils on a look base that is not their own", async () => {
  vi.mocked(versioned.sha256Of).mockResolvedValue("another file");
  const home = show();
  home.tap(56, 366);
  await settle(300);
  expect(home.feet()[0]).toBeLessThan(96);
  expect(home.look()).toBeNull();
});

it("makes Mimiku happy once when it stops beside her, and again only after it was away", async () => {
  const home = show();
  // Behind the fire, then to her.
  home.tap(150, 310);
  await settle(3000);
  expect(home.speech()).toBe("");
  home.tap(250, 335);
  await settle(1000);
  expect(home.speech()).toBe("");
  await settle(700);
  expect(home.feet()).toEqual([250, 335]);
  expect(home.speech()).toBe("有 2 件任務在等你");
  expect(home.layer("mimiku").dataset.happy).toBe("");
  await settle(12_000);
  expect(home.speech()).toBe("");
  home.tap(256, 338);
  await settle(1000);
  expect(home.speech()).toBe("");
  home.tap(150, 310);
  await settle(3000);
  home.tap(250, 335);
  await settle(2000);
  expect(home.speech()).toBe("有 2 件任務在等你");
});

it("lets Mimiku answer a tap on her, without walking", async () => {
  const home = show();
  fireEvent.click(home.layer("mimiku"), { clientX: 290, clientY: 340 });
  await settle(1000);
  expect(home.speech()).toBe("有 2 件任務在等你");
  expect(home.feet()).toEqual([96, 366]);
});
