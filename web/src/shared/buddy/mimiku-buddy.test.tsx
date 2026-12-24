import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MimikuBuddy } from "./mimiku-buddy";

const drawImage = vi.fn();
let sheets: { onload: (() => void) | null; src: string }[];
let desktop: boolean;
let changeMedia: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, "random").mockReturnValue(0);
  drawImage.mockClear();
  sheets = [];
  desktop = false;
  vi.stubGlobal("Image", class { onload = null; src = ""; constructor() { sheets.push(this); } });
  vi.stubGlobal("matchMedia", () => ({
    get matches() { return desktop; },
    addEventListener: (_: string, listener: () => void) => { changeMedia = listener; },
    removeEventListener: () => {},
  }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(), drawImage } as never);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const buddy = (container: HTMLElement) => container.querySelector("canvas")!;
const hidePage = (hidden: boolean) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  document.dispatchEvent(new Event("visibilitychange"));
};

it("shows nothing until the art has loaded, and is decorative", () => {
  const { container } = render(<MimikuBuddy />);
  expect(buddy(container).hidden).toBe(true);
  expect(buddy(container)).toHaveAttribute("aria-hidden", "true");
  expect(buddy(container).tabIndex).toBe(-1);
  act(() => sheets[0].onload!());
  expect(buddy(container).hidden).toBe(false);
});

it("blinks for 130ms after 2.6 to 5.8 seconds, again and again", () => {
  const { container } = render(<MimikuBuddy />);
  act(() => sheets[0].onload!());
  for (const [random, wait] of [[0, 2600], [1, 5800]]) {
    vi.mocked(Math.random).mockReturnValue(random);
    hidePage(false);
    for (let round = 0; round < 2; round += 1) {
      vi.advanceTimersByTime(wait - 1);
      expect(buddy(container).dataset.frame).toBe("0");
      vi.advanceTimersByTime(1);
      expect(buddy(container).dataset.frame).toBe("2");
      vi.advanceTimersByTime(130);
      expect(buddy(container).dataset.frame).toBe("0");
    }
  }
});

it("runs no timer on a hidden page or after it is gone", () => {
  const { container, unmount } = render(<MimikuBuddy />);
  act(() => sheets[0].onload!());
  vi.advanceTimersByTime(2600);
  hidePage(true);
  expect(buddy(container).dataset.frame).toBe("0");
  expect(vi.getTimerCount()).toBe(0);
  hidePage(false);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("draws the native frame of the variant for the window width at 1×", () => {
  const { container } = render(<MimikuBuddy />);
  expect(sheets[0].src).toBe("/pixel-ui/v1/motion/mimiku-idle-phone.png");
  expect([buddy(container).width, buddy(container).height]).toEqual([96, 100]);
  desktop = true;
  act(() => changeMedia());
  expect(sheets.at(-1)!.src).toBe("/pixel-ui/v1/motion/mimiku-idle-desktop.png");
  expect([buddy(container).width, buddy(container).height]).toEqual([118, 123]);
  act(() => sheets.at(-1)!.onload!());
  vi.advanceTimersByTime(2600);
  expect(drawImage.mock.lastCall!.slice(1)).toEqual([236, 0, 118, 123, 0, 0, 118, 123]);
});
