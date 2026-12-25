import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

import layout from "../../../public/pixel-ui/v1/scenes/home/layout.json";
import { avatarClasses } from "@/shared/avatar/avatar-classes";
import {
  facingOf, isBeside, isFree, planWalk, poseOf, readPlace, savePlace, stepVisit, stepWalk, toFloor, walkAreas, walkTiming, type Point, type Visit,
} from "./home-walk";
import { walkSheet } from "./home-walk-art";

const { desktop, phone } = walkAreas;
const ground = { desktop: { x: 390, y: 366 }, phone: { x: 96, y: 366 } };
const variants = ["desktop", "phone"] as const;
afterEach(() => localStorage.clear());

describe("where the avatar may stand", () => {
  it("keeps the whole cell clear of the card, the dialogue and the navigation, at every free point", () => {
    for (const variant of variants) {
      const { avatarSlots: { warrior: slot }, safeZones } = layout[variant];
      const { left, top, right, bottom } = walkAreas[variant].bounds;
      const wrong: string[] = [];
      for (let y = top; y <= bottom; y += 1) for (let x = left; x <= right; x += 1) {
        if (!isFree(walkAreas[variant], { x, y })) continue;
        const cell = { x: x - (slot.ground[0] - slot.x), y: y - (slot.ground[1] - slot.y) };
        for (const [name, [zx, zy, width, height]] of Object.entries(safeZones)) {
          if (cell.x < zx + width && cell.x + slot.width > zx && cell.y < zy + height && cell.y + slot.height > zy) wrong.push(`${variant} ${x},${y} ${name}`);
        }
      }
      expect(wrong).toEqual([]);
    }
  });

  it("includes the usual place of every class", () => {
    for (const variant of variants) for (const avatarClass of avatarClasses) {
      const [x, y] = layout[variant].avatarSlots[avatarClass].ground;
      expect({ x, y }).toEqual(ground[variant]);
      expect(isFree(walkAreas[variant], { x, y })).toBe(true);
    }
  });

  it("brings a point outside to the edge, and out of the cut-off corners", () => {
    expect(toFloor(phone, { x: -20, y: 40 })).toEqual({ x: 48, y: 300 });
    expect(toFloor(phone, { x: 999, y: 999 })).toEqual({ x: 342, y: 424 });
    expect(toFloor(desktop, { x: 100, y: 310 })).toEqual({ x: 100, y: 352 });
    expect(toFloor(desktop, { x: 375, y: 305 })).toEqual({ x: 380, y: 305 });
    expect(toFloor(desktop, { x: 900, y: 290 })).toEqual({ x: 870, y: 318 });
  });
});

describe("a walk to a tap", () => {
  it("goes straight to the place", () => {
    expect(planWalk(desktop, ground.desktop, { x: 200.4, y: 399.6 })).toEqual([{ x: 200, y: 400 }]);
    expect(planWalk(desktop, ground.desktop, ground.desktop)).toEqual([]);
  });

  it.each([
    ["fire", desktop, ground.desktop, { x: 537, y: 359 }], ["fire", phone, ground.phone, { x: 195, y: 366 }],
    ["mimiku", desktop, { x: 672, y: 410 }, { x: 672, y: 384 }], ["mimiku", phone, { x: 290, y: 300 }, { x: 290, y: 388 }],
  ] as const)("stops at the edge of the %s", (id, area, from, to) => {
    const [end, ...more] = planWalk(area, from, to);
    expect(more).toEqual([]);
    expect(isFree(area, end)).toBe(true);
    const { center, radius } = area.blockers.find((blocker) => blocker.id === id)!;
    const reach = (at: Point) => Math.hypot((at.x - center![0]) / radius![0], (at.y - center![1]) / radius![1]);
    expect(reach(end)).toBeGreaterThanOrEqual(1);
    expect(reach(end)).toBeLessThan(1.1);
    // From there it can go away again.
    expect(planWalk(area, end, from).at(-1)).toEqual(from);
  });

  it("does not go through the fire to a place behind it", () => {
    const [end] = planWalk(desktop, ground.desktop, { x: 600, y: 356 });
    expect(end.x).toBeLessThan(480);
  });

  it("goes round the corner that the card cuts off", () => {
    expect(planWalk(desktop, { x: 440, y: 300 }, { x: 100, y: 352 })).toEqual([{ x: 380, y: 352 }, { x: 100, y: 352 }]);
    expect(planWalk(desktop, { x: 100, y: 352 }, { x: 440, y: 300 })).toEqual([{ x: 380, y: 352 }, { x: 440, y: 300 }]);
  });

  it("always ends on free floor, from anywhere to anywhere", () => {
    let seed = 7;
    const random = (max: number) => { seed = (seed * 48271) % 2147483647; return seed % max; };
    for (const variant of variants) {
      const { width, height } = layout[variant];
      let at: Point = ground[variant];
      for (let walk = 0; walk < 2000; walk += 1) {
        at = planWalk(walkAreas[variant], at, { x: random(width), y: random(height) }).at(-1) ?? at;
        if (!isFree(walkAreas[variant], at)) throw new Error(`${variant} ${at.x},${at.y}`);
      }
    }
  });
});

it("steps with the keys, along an edge where one direction is free", () => {
  expect(stepWalk(desktop, { x: 300, y: 380 }, { x: 1, y: 0 }, 4)).toEqual({ x: 304, y: 380 });
  const slanted = stepWalk(desktop, { x: 300, y: 380 }, { x: -1, y: 1 }, 10);
  expect(Math.hypot(slanted.x - 300, slanted.y - 380)).toBeCloseTo(10, 5);
  expect(stepWalk(desktop, { x: 300, y: 410 }, { x: 0, y: 1 }, 4)).toEqual({ x: 300, y: 410 });
  const slid = stepWalk(desktop, { x: 300, y: 410 }, { x: 1, y: 1 }, 4);
  expect(slid.x).toBeGreaterThan(302);
  expect(slid.y).toBeCloseTo(410, 0);
});

it("faces the longer way", () => {
  expect(facingOf(10, 4, "down")).toBe("right");
  expect(facingOf(-10, 4, "down")).toBe("left");
  expect(facingOf(3, -4, "down")).toBe("up");
  expect(facingOf(3, 4, "up")).toBe("down");
  expect(facingOf(0, 0, "left")).toBe("left");
});

it("draws the side view for left and right, and its idle animation when it stands facing the reader", () => {
  expect((["down", "up", "left", "right"] as const).map((facing) => [poseOf(facing, true), poseOf(facing, false)])).toEqual([
    ["walk-down", null], ["walk-up", "stand-up"], ["walk-side", "stand-side"], ["walk-side", "stand-side"],
  ]);
});

it("greets once for a visit, and not again within ten seconds", () => {
  let visit: Visit = { met: false, at: null };
  const step = (near: boolean, stopped: boolean, now: number) => {
    const next = stepVisit(visit, near, stopped, now);
    visit = next.visit;
    return next.greet;
  };
  expect(step(true, false, 0)).toBe(false);
  expect(step(true, true, 100)).toBe(true);
  expect(step(true, true, 60_000)).toBe(false);
  expect(step(false, false, 61_000)).toBe(false);
  expect(step(true, true, 62_000)).toBe(true);
  step(false, true, 63_000);
  expect(step(true, true, 62_000 + walkTiming.greetEvery - 1)).toBe(false);
  step(false, true, 72_500);
  expect(step(true, true, 73_000)).toBe(true);
});

it("counts 90 and 70 pixels around Mimiku's feet as beside her", () => {
  expect([isBeside("desktop", { x: 582, y: 384 }), isBeside("desktop", { x: 581, y: 384 })]).toEqual([true, false]);
  expect([isBeside("phone", { x: 220, y: 388 }), isBeside("phone", { x: 219, y: 388 })]).toEqual([true, false]);
});

describe("the place kept on this device", () => {
  it("comes back exactly, for each scene its own", () => {
    savePlace("desktop", { x: 123, y: 377 });
    expect(readPlace("phone")).toBeNull();
    savePlace("phone", { x: 77, y: 401 });
    expect([readPlace("desktop"), readPlace("phone")]).toEqual([{ x: 123, y: 377 }, { x: 77, y: 401 }]);
    expect(JSON.parse(localStorage.getItem("mimic.home.walk")!).phone.x).toBeCloseTo(29 / 294, 6);
  });

  it("moves with an area of another size, and out of what stands there now", () => {
    savePlace("phone", { x: 48 + 147, y: 424 });
    expect(readPlace("phone", { bounds: { left: 0, top: 0, right: 100, bottom: 50 }, blockers: [] })).toEqual({ x: 50, y: 50 });
    const area = { bounds: { left: 0, top: 0, right: 100, bottom: 50 }, blockers: [{ id: "new", center: [50, 50], radius: [20, 10] }] };
    const at = readPlace("phone", area)!;
    expect(isFree(area, at)).toBe(true);
    expect(Math.hypot(at.x - 50, at.y - 50)).toBeLessThan(13);
  });

  it.each(["", "nonsense", "null", "[]", "5", '{"phone":null}', '{"phone":{"x":2,"y":0}}', '{"phone":{"x":"0","y":0}}', '{"phone":{"x":-0.1,"y":0}}'])(
    "falls back for %j", (kept) => {
      localStorage.setItem("mimic.home.walk", kept);
      expect(readPlace("phone")).toBeNull();
    });
});

it("asks for every sheet by the version of the file that is served", () => {
  for (const variant of variants) for (const avatarClass of avatarClasses) {
    for (const pose of ["walk-down", "walk-up", "walk-side", "stand-up", "stand-side"] as const) {
      const [address, version] = walkSheet(avatarClass, variant, pose).source.split("?v=");
      expect(version).toBe(createHash("sha256").update(readFileSync(`public${address}`)).digest("hex").slice(0, 8));
    }
  }
});
