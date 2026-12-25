import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { act, cleanup, fireEvent } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { PNG } from "pngjs";
import { createRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { render } from "@/test/render-with-intl";

import eyes from "../../../public/pixel-ui/v1/mimiku/buddy/eyes.json";
import { resetTurns, useBuddyLines } from "./buddy-lines";
import { announceRecordSaved, setBuddyShown, setSpeaksWhenSaved } from "./buddy-settings";
import { MimikuBuddy } from "./mimiku-buddy";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/app/personal") }));

const drawImage = vi.fn();
const fillRect = vi.fn();
let sheets: { onload: (() => void) | null; src: string }[];
let desktop: boolean;
/** What the server answers for the look base. */
let lookBase: (file: string) => Uint8Array<ArrayBuffer>;
let reduced: boolean;
const mediaListeners = new Set<() => void>();

const rect = (left: number, top: number, right: number, bottom: number) =>
  ({ left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => null }) as DOMRect;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(1);
  localStorage.clear();
  resetTurns();
  drawImage.mockClear();
  fillRect.mockClear();
  mediaListeners.clear();
  sheets = [];
  desktop = false;
  lookBase = (file) => new Uint8Array(readFileSync(path.join(process.cwd(), "public", file)));
  vi.stubGlobal("fetch", vi.fn(async (address: string) => new Response(lookBase(address.split("?")[0]))));
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: () => "blob:look", revokeObjectURL: vi.fn() }));
  vi.spyOn(crypto.subtle, "digest").mockImplementation(async (_, bytes) =>
    new Uint8Array(createHash("sha256").update(new Uint8Array(bytes as ArrayBuffer)).digest()).buffer);
  reduced = false;
  vi.stubGlobal("innerWidth", 390);
  vi.stubGlobal("innerHeight", 844);
  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(390);
  vi.stubGlobal("Image", class { onload = null; src = ""; constructor() { sheets.push(this); } });
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query.includes("reduce") ? reduced : desktop; },
    addEventListener: (_: string, listener: () => void) => { mediaListeners.add(listener); },
    removeEventListener: (_: string, listener: () => void) => { mediaListeners.delete(listener); },
  }));
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.className.includes("rail")) return this.dataset.quick ? rect(8, 72, 382, 700) : rect(8, 72, 382, 760);
    return rect(0, 0, 0, 0);
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return { canvas: this, clearRect: vi.fn(), drawImage, fillRect } as never;
  });
});
afterEach(() => {
  cleanup();
  setBuddyShown(true);
  setSpeaksWhenSaved(true);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const refs = { quickRef: createRef<HTMLElement>(), sideMenuRef: createRef<HTMLElement>() };
/** The look base arrives through `fetch`, a little after the other images are asked for. */
const load = async () => {
  await settle();
  act(() => sheets.forEach((sheet) => sheet.onload!()));
};
async function show({ loaded = true, children = null as React.ReactNode } = {}) {
  const result = render(<div data-testid="shell">{children}<MimikuBuddy quick {...refs} /></div>);
  const buddy = () => result.container.querySelector<HTMLElement>("[data-mimiku-buddy]")!;
  if (loaded) await load();
  return { ...result, buddy, shell: result.getByTestId("shell") };
}
const at = (element: HTMLElement) => element.style.transform;
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const point = (clientX: number, clientY: number) => ({ clientX, clientY, pointerId: 1, button: 0 });
const hidePage = (hidden: boolean) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  document.dispatchEvent(new Event("visibilitychange"));
};

it("shows nothing until all the art has loaded, and is decorative", async () => {
  const { buddy } = await show({ loaded: false });
  await settle();
  const address = (name: string) => {
    const file = `mimiku/buddy/${name}-small.png` as keyof typeof eyes.images;
    return `/pixel-ui/v1/${file}?v=${eyes.images[file].slice(0, 8)}`;
  };
  expect(sheets.map(({ src }) => src).sort()).toEqual([...["concerned", "happy", "held", "idle", "sleep"].map(address), "blob:look"]);
  expect(vi.mocked(fetch).mock.calls).toEqual([[address("lookbase")]]);
  act(() => sheets.slice(1).forEach((sheet) => sheet.onload!()));
  expect(buddy().hidden).toBe(true);
  act(() => sheets[0].onload!());
  expect(buddy().hidden).toBe(false);
  expect(buddy()).toHaveAttribute("aria-hidden", "true");
  expect(buddy().querySelector("[tabindex], button, a")).toBeNull();
  expect(buddy().tabIndex).toBe(-1);
});

/** Every pupil pixel for a look (row by row, 4 is the middle), as recorded with the art. */
const pupilsAt = (look: number) => eyes.small.eyes.flatMap(({ origin, offsets, pupil }) =>
  pupil.pixels.flatMap((row, dy) => row.map((_, dx) => [origin[0] + offsets[look][0] + dx, origin[1] + offsets[look][1] + dy, 1, 1])));

it("keeps the pupils inside the white of the eye in every direction", () => {
  for (const { bounds: [left, top, right, bottom], offsets, origin, pupil } of [...eyes.desktop.eyes, ...eyes.small.eyes]) {
    expect(offsets).toHaveLength(9);
    for (const [x, y] of offsets) {
      expect(origin[0] + x).toBeGreaterThanOrEqual(left);
      expect(origin[1] + y).toBeGreaterThanOrEqual(top);
      expect(origin[0] + x + pupil.width - 1).toBeLessThanOrEqual(right);
      expect(origin[1] + y + pupil.height - 1).toBeLessThanOrEqual(bottom);
    }
  }
});

it("leaves eye white on all four sides of the small pupils, so that they never merge with the frame", async () => {
  const art = PNG.sync.read(await readFile(path.join(process.cwd(), "public/pixel-ui/v1/mimiku/buddy/lookbase-small.png")));
  // White, and the ivory along the lower edge of the eyes.
  const white = ["255,255,255,255", "241,234,205,255"];
  const wrong: string[] = [];
  eyes.small.eyes.forEach(({ offsets, origin, pupil: { width, height } }, eye) => offsets.forEach(([dx, dy], look) => {
    for (let y = -1; y <= height; y += 1) for (let x = -1; x <= width; x += 1) {
      if ((x < 0 || x === width) && (y < 0 || y === height)) continue;
      const at = ((origin[1] + dy + y) * art.width + origin[0] + dx + x) * 4;
      const color = art.data.subarray(at, at + 4).join();
      if (!white.includes(color)) wrong.push(`eye ${eye}, look ${look}, pixel ${x},${y}: ${color}`);
    }
  }));
  expect(wrong).toEqual([]);
});

it("draws native pixels, the pupils on the looking face included", async () => {
  const { buddy } = await show();
  expect(at(buddy())).toBe("translate(8px, 693px)");
  expect(drawImage.mock.lastCall!.slice(1)).toEqual([0, 0, 64, 67, 0, 0, 64, 67]);
  expect(fillRect.mock.calls).toEqual(pupilsAt(4));
  fillRect.mockClear();
  fireEvent.pointerDown(document.body, point(5, 80));
  expect(buddy().dataset.look).toBe("up");
  expect(fillRect.mock.calls).toEqual(pupilsAt(1));
  fireEvent.pointerDown(document.body, point(380, 80));
  expect(buddy().dataset.look).toBe("up-right");
});

it.each(["small", "desktop"] as const)("draws the whole picture, and no pupils, when the %s look base is another version", async (variant) => {
  desktop = variant === "desktop";
  lookBase = () => new Uint8Array([1, 2, 3]);
  const { buddy } = await show();
  expect(buddy().hidden).toBe(false);
  expect(buddy().dataset.face).toBe("look");
  const [image, ...area] = drawImage.mock.lastCall!;
  expect(image.src).toContain(desktop ? "/motion/mimiku-idle-desktop.png?v=" : "/mimiku/buddy/idle-small.png?v=");
  expect(area.slice(0, 4)).toEqual(desktop ? [0, 0, 118, 123] : [0, 0, 64, 67]);
  fireEvent.pointerDown(document.body, point(380, 80));
  expect(buddy().dataset.look).not.toBe("ahead");
  expect(fillRect).not.toHaveBeenCalled();
});

it("shows nothing when the look base cannot be loaded", async () => {
  vi.mocked(fetch).mockRejectedValue(new TypeError("offline"));
  expect((await show()).buddy().hidden).toBe(true);
});

it("switches the art at 768px; the taller desktop happy frames keep their feet", async () => {
  desktop = true;
  const { buddy } = await show();
  expect(buddy().dataset.mimikuBuddy).toBe("desktop");
  const canvas = buddy().querySelector("canvas")!;
  expect([canvas.width, canvas.height, canvas.style.left, canvas.style.top]).toEqual([120, 126, "-1px", "-3px"]);
  fireEvent.pointerDown(buddy(), point(60, 700));
  fireEvent.pointerUp(buddy(), point(60, 700));
  expect(drawImage.mock.lastCall!.slice(1)).toEqual([0, 0, 120, 126, 0, 0, 120, 126]);
  desktop = false;
  act(() => mediaListeners.forEach((listener) => listener()));
  await load();
  expect(buddy().dataset.mimikuBuddy).toBe("small");
});

it("keeps its place on this device after a drag", async () => {
  const { buddy, unmount } = await show();
  fireEvent.pointerDown(buddy(), point(40, 720));
  fireEvent.pointerMove(buddy(), point(300, 400));
  expect(buddy().dataset.pose).toBe("held");
  fireEvent.pointerUp(buddy(), point(300, 400));
  act(() => { vi.advanceTimersByTime(1000); });
  expect(buddy().dataset).toMatchObject({ side: "right", pose: "idle" });
  const place = at(buddy()).match(/\d+/g)!;
  expect(place[0]).toBe("318");
  unmount();
  sheets = [];
  const again = await show();
  expect(at(again.buddy()).match(/\d+/g)![0]).toBe("318");
  expect(Math.abs(Number(at(again.buddy()).match(/\d+/g)![1]) - Number(place[1]))).toBeLessThanOrEqual(1);
});

it.each(['{"side":"up","ratio":1}', '{"side":"left","ratio":7}', "null", "{"])("ignores a stored place it cannot use: %s", async (stored) => {
  localStorage.setItem("mimic.buddy.place", stored);
  expect(at((await show()).buddy())).toBe("translate(8px, 693px)");
});

it("takes its own taps, and only watches the others", async () => {
  const pressed = vi.fn();
  const { buddy, getByRole } = await show({ children: <button onClick={pressed} onPointerDown={pressed}>x</button> });
  document.addEventListener("pointerdown", pressed);
  fireEvent.pointerDown(buddy(), point(40, 720));
  fireEvent.click(buddy());
  expect(pressed).not.toHaveBeenCalled();
  const down = new MouseEvent("pointerdown", { bubbles: true, cancelable: true });
  getByRole("button").dispatchEvent(down);
  fireEvent.click(getByRole("button"));
  expect(down.defaultPrevented).toBe(false);
  expect(pressed).toHaveBeenCalledTimes(3);
  document.removeEventListener("pointerdown", pressed);
});

it("goes away for a dialog, the record animation and a text field, and comes back at the same place", async () => {
  const { buddy, container } = await show({ children: <><dialog /><div data-record-ledger-companion hidden /><input aria-label="t" /><textarea /><input type="checkbox" /></> });
  const before = at(buddy());
  const dialog = container.querySelector("dialog")!;
  const companion = container.querySelector<HTMLElement>("[data-record-ledger-companion]")!;
  for (const [cover, uncover] of [
    [() => dialog.setAttribute("open", ""), () => dialog.removeAttribute("open")],
    [() => { companion.hidden = false; }, () => { companion.hidden = true; }],
    [() => container.querySelector("input")!.focus(), () => container.querySelector("input")!.blur()],
    [() => container.querySelector("textarea")!.focus(), () => container.querySelector("textarea")!.blur()],
  ]) {
    act(cover);
    await settle();
    expect(buddy().hidden).toBe(true);
    act(uncover);
    await settle();
    expect(buddy().hidden).toBe(false);
    expect(at(buddy())).toBe(before);
  }
  act(() => container.querySelector<HTMLElement>("[type=checkbox]")!.focus());
  expect(buddy().hidden).toBe(false);
});

it("does not stand on the links of a low desktop menu", async () => {
  desktop = true;
  localStorage.setItem("mimic.buddy.place", '{"side":"right","ratio":1}');
  const menu = document.createElement("div");
  const links = menu.appendChild(document.createElement("ul"));
  links.getBoundingClientRect = () => rect(0, 72, 240, 700);
  const { container } = render(<div><MimikuBuddy quick quickRef={refs.quickRef} sideMenuRef={{ current: menu }} /></div>);
  await load();
  const buddy = container.querySelector<HTMLElement>("[data-mimiku-buddy]")!;
  expect(buddy.hidden).toBe(false);
  fireEvent.pointerDown(buddy, point(350, 620));
  fireEvent.pointerMove(buddy, point(100, 620));
  fireEvent.pointerUp(buddy, point(100, 620));
  expect(buddy.hidden).toBe(true);
});

it("goes away while the on-screen keyboard takes 150px or more, but not for a zoomed page", async () => {
  const viewport = Object.assign(new EventTarget(), { height: 844, scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  const { buddy } = await show();
  const resize = (height: number, scale = 1) => { Object.assign(viewport, { height, scale }); viewport.dispatchEvent(new Event("resize")); return buddy().hidden; };
  expect(resize(844 - 149)).toBe(false);
  expect(resize(844 - 150)).toBe(true);
  expect(resize(422, 2)).toBe(false);
});

it("cheers a saved record after the record animation", async () => {
  const { buddy, container } = await show({ children: <div data-record-ledger-companion hidden /> });
  const companion = container.querySelector<HTMLElement>("[data-record-ledger-companion]")!;
  companion.hidden = false;
  announceRecordSaved();
  await settle();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(buddy().hidden).toBe(true);
  companion.hidden = true;
  await settle();
  expect(buddy().dataset.pose).toBe("recorded");
});

function Lines({ lines }: { lines: string[] }) {
  useBuddyLines("page", lines);
  return null;
}
const speech = () => document.querySelector<HTMLElement>("[data-mimiku-speech]")!;
const tap = (buddy: HTMLElement) => {
  fireEvent.pointerDown(buddy, point(40, 720));
  fireEvent.pointerUp(buddy, point(40, 720));
};
const pass = (length: number) => act(async () => { await vi.advanceTimersByTimeAsync(length); });

it("says one sentence of the page after the other in a live region, each for 2.5 seconds", async () => {
  const { buddy } = await show({ children: <Lines lines={["one", "two"]} /> });
  expect(speech()).toHaveAttribute("role", "status");
  expect(speech()).toHaveAttribute("aria-live", "polite");
  expect(speech().closest("[aria-hidden]")).toBeNull();
  expect(speech()).toHaveTextContent(/^$/);
  tap(buddy());
  expect(buddy().dataset.pose).toBe("happy");
  expect(speech()).toHaveTextContent(/^one$/);
  expect(speech().dataset).toMatchObject({ speaking: "on", side: "left" });
  await pass(1000);
  tap(buddy());
  expect(speech()).toHaveTextContent(/^two$/);
  await pass(2499);
  expect(speech().dataset.speaking).toBe("on");
  await pass(1);
  expect(speech().dataset.speaking).toBe("leaving");
  await pass(150);
  expect(speech()).toHaveTextContent(/^$/);
  expect(speech().dataset.speaking).toBeUndefined();
  tap(buddy());
  expect(speech()).toHaveTextContent(/^one$/);
});

it("has a general sentence for pages without any", async () => {
  const { buddy } = await show({ children: <Lines lines={[]} /> });
  tap(buddy());
  expect(speech()).toHaveTextContent("我在這裡陪你記帳");
});

it("stops at once for a drag, a dialog, the keyboard and another page", async () => {
  const { buddy, container, rerender } = await show({ children: <><dialog /><input aria-label="t" /></> });
  const dialog = container.querySelector("dialog")!;
  const input = container.querySelector("input")!;
  for (const [stop, resume] of [
    [() => fireEvent.pointerDown(buddy(), point(40, 720)) && fireEvent.pointerMove(buddy(), point(60, 700)), () => fireEvent.pointerUp(buddy(), point(60, 700))],
    [() => dialog.setAttribute("open", ""), () => dialog.removeAttribute("open")],
    [() => input.focus(), () => input.blur()],
  ]) {
    tap(buddy());
    expect(speech()).not.toHaveTextContent(/^$/);
    act(() => { stop(); });
    await settle();
    expect(speech()).toHaveTextContent(/^$/);
    act(() => { resume(); });
    await pass(1000);
  }
  tap(buddy());
  vi.mocked(usePathname).mockReturnValue("/app/tasks");
  rerender(<div data-testid="shell"><dialog /><input aria-label="t" /><MimikuBuddy quick {...refs} /></div>);
  expect(speech()).toHaveTextContent(/^$/);
  vi.mocked(usePathname).mockReturnValue("/app/personal");
});

it("wakes up without a word", async () => {
  const { buddy } = await show();
  await pass(16_000);
  expect(buddy().dataset.pose).toBe("sleep");
  tap(buddy());
  expect(buddy().dataset.pose).toBe("startled");
  expect(speech()).toHaveTextContent(/^$/);
});

it("appears and goes without a transition when nothing may move", async () => {
  reduced = true;
  const { buddy } = await show();
  tap(buddy());
  expect(speech().dataset.calm).toBe("true");
  await pass(2500);
  expect(speech().dataset.speaking).toBeUndefined();
});

it("says something about a saved record, unless that is switched off", async () => {
  const { buddy } = await show({ children: <Lines lines={["page"]} /> });
  for (const line of ["記好了！", "收進寶箱了", "又記好一筆", "記好了！"]) {
    announceRecordSaved();
    await pass(700);
    expect(speech()).toHaveTextContent(line);
    await pass(3000);
  }
  act(() => setSpeaksWhenSaved(false));
  announceRecordSaved();
  await pass(700);
  expect(buddy().dataset.pose).toBe("recorded");
  expect(speech()).toHaveTextContent(/^$/);
  tap(buddy());
  expect(speech()).toHaveTextContent("page");
});

it("runs no timer on a hidden page, and none after it is gone", async () => {
  const { unmount } = await show();
  expect(vi.getTimerCount()).toBe(1);
  hidePage(true);
  expect(vi.getTimerCount()).toBe(0);
  hidePage(false);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([["the system setting", () => { reduced = true; }], ["paused scenes", () => localStorage.setItem("mimic.landing.animation-paused", "true")]])(
  "does not move with %s", async (_, set) => {
    set();
    const { buddy } = await show();
    const seen = new Set([at(buddy())]);
    for (let step = 0; step < 80; step += 1) { act(() => { vi.advanceTimersByTime(200); }); seen.add(at(buddy())); }
    expect(seen.size).toBe(1);
    expect(buddy().dataset).toMatchObject({ pose: "sleep", dots: "" });
  });

it("asks the page for room at its end only while it stands there", async () => {
  const { buddy, shell, unmount } = await show();
  const room = () => shell.style.getPropertyValue("--mimic-buddy-clearance");
  expect(room()).toBe(`${844 - 693 + 16}px`);
  fireEvent.pointerDown(buddy(), point(40, 720));
  fireEvent.pointerMove(buddy(), point(40, 300));
  fireEvent.pointerUp(buddy(), point(40, 300));
  expect(room()).toBe("0px");
  unmount();
  expect(room()).toBe("");
});

it("can be switched off and on for this device at once", async () => {
  const { buddy } = await show();
  act(() => setBuddyShown(false));
  expect(buddy()).toBeNull();
  expect(localStorage.getItem("mimic.buddy.hidden")).toBe("true");
  act(() => setBuddyShown(true));
  expect(buddy()).not.toBeNull();
});
