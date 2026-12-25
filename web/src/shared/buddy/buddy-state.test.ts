import { describe, expect, it } from "vitest";

import { eyesOf } from "./buddy-art";
import {
  buddyClearance, createBuddy, lookNames, nextBuddyTime, stepBuddy, viewBuddy,
  type BuddyEvent, type BuddyLayout, type BuddyPlace, type Point,
} from "./buddy-state";

const phone: BuddyLayout = {
  width: 390, height: 844, size: { width: 64, height: 67 }, eyes: eyesOf("small"),
  x: { left: 8, right: 318 }, top: 72, bottom: { left: 693, right: 633 }, menu: false,
};
const desktop: BuddyLayout = {
  width: 1280, height: 800, size: { width: 118, height: 123 }, eyes: eyesOf("desktop"),
  x: { left: 61, right: 1154 }, top: 72, bottom: { left: 661, right: 593 }, menu: true,
};

/** Runs the machine the way the component does: one timer, set to `nextBuddyTime`. */
function start({ layout = phone, place = { side: "left", ratio: 1 } as BuddyPlace, calm = false, random = 0 } = {}) {
  let now = 0;
  let ticks = 0;
  let state = createBuddy({ layout, place, calm, now, random });
  const buddy = {
    get state() { return state; },
    get now() { return now; },
    get ticks() { return ticks; },
    get view() { return viewBuddy(state, now); },
    send(event: BuddyEvent) { state = stepBuddy(state, event, now, random); return buddy; },
    /** Calls `see` at every change on the way. */
    wait(length: number, see?: (view: ReturnType<typeof viewBuddy>, at: number) => void) {
      const end = now + length;
      for (let next = nextBuddyTime(state, now); next !== null && next <= end; next = nextBuddyTime(state, now)) {
        if (next <= now) throw new Error(`no progress at ${now}`);
        now = next;
        ticks += 1;
        buddy.send({ type: "tick" });
        see?.(buddy.view, now);
      }
      now = end;
      return buddy;
    },
    down: (x: number, y: number, on = true) => buddy.send({ type: "down", on, id: 1, point: { x, y } }),
    move: (x: number, y: number) => buddy.send({ type: "move", id: 1, point: { x, y } }),
    up: (x: number, y: number) => buddy.send({ type: "up", id: 1, point: { x, y } }),
    tap: () => { const { x, y } = buddy.view; return buddy.down(x + 30, y + 30).wait(80).up(x + 30, y + 30); },
    /** From the middle of the box to the point, released there. */
    drag: ({ x, y }: Point) => {
      const { size } = state.layout;
      const from = buddy.view;
      return buddy.down(from.x + size.width / 2, from.y + size.height / 2).wait(20).move(x, y).wait(20).up(x, y);
    },
  };
  return buddy;
}

describe("doing nothing", () => {
  it.each([[0, 2600], [1, 5800], [0.5, 4200]])("blinks for 130ms, 2.6 to 5.8 seconds apart (random %d)", (random, about) => {
    const buddy = start({ random });
    const blinks: number[] = [];
    buddy.wait(14_000, (view, at) => { if (view.face.sheet === "blink" && blinks.at(-1) !== at) blinks.push(at); });
    expect(blinks.length).toBeGreaterThan(1);
    expect(blinks[0]).toBeGreaterThanOrEqual(2600);
    expect(blinks[0]).toBeLessThanOrEqual(5800);
    expect(Math.abs(blinks[0] - about)).toBeLessThanOrEqual(600);
    const again = start({ random }).wait(blinks[0]);
    expect(again.wait(129).view.face.sheet).toBe("blink");
    expect(again.wait(1).view.face).toEqual({ sheet: "look", look: 4 });
  });

  it("moves the body by one pixel every 600ms", () => {
    const buddy = start({ random: 1 });
    expect(buddy.view.y).toBe(693);
    expect(buddy.wait(600).view.y).toBe(692);
    expect(buddy.wait(600).view.y).toBe(693);
    expect(buddy.view.x).toBe(8);
  });

  it("needs no more than two timers a second", () => {
    for (const random of [0, 0.5, 1]) expect(start({ random }).wait(14_000).ticks).toBeLessThanOrEqual(28);
  });
});

describe("looking", () => {
  it.each([
    ["up-left", -100, -100], ["up", 0, -100], ["up-right", 100, -100],
    ["left", -100, 0], ["center", 3, 3], ["right", 100, 0],
    ["down-left", -100, 100], ["down", 0, 100], ["down-right", 100, 100],
  ])("looks %s at a tap there, for 1.6 seconds", (name, dx, dy) => {
    const buddy = start({ random: 1 });
    buddy.down(8 + 35 + dx, 693 + 14 + dy, false);
    expect(buddy.view.face).toEqual({ sheet: "look", look: lookNames.indexOf(name as never) });
    expect(buddy.wait(1599).view.face).toEqual({ sheet: "look", look: lookNames.indexOf(name as never) });
    expect(buddy.wait(1).view.face).toEqual({ sheet: "look", look: 4 });
  });

  it("follows the mouse, which also keeps it awake but does not wake it", () => {
    const buddy = start({ random: 1 }).wait(14_000).send({ type: "hover", point: { x: 380, y: 100 } });
    expect(buddy.view.face).toEqual({ sheet: "look", look: 2 });
    expect(buddy.wait(14_999).view.pose).not.toBe("sleep");
    expect(buddy.wait(1).view.pose).toBe("sleep");
    expect(buddy.send({ type: "hover", point: { x: 380, y: 100 } }).view.pose).toBe("sleep");
  });
});

describe("a tap on Mimiku", () => {
  it("makes it happy for 1.2 seconds, with one hop in whole pixels", () => {
    const buddy = start({ random: 1 }).tap();
    expect(buddy.view).toMatchObject({ pose: "happy", face: { sheet: "happy", frame: 0 } });
    const heights = new Set<number>();
    const frames = new Set<unknown>();
    buddy.wait(1199, (view) => { heights.add(view.y - 693); frames.add(JSON.stringify(view.face)); });
    expect(Math.min(...heights)).toBe(-10);
    expect([...heights].every(Number.isInteger)).toBe(true);
    expect(frames.size).toBe(2);
    expect(buddy.view.pose).toBe("happy");
    expect(buddy.wait(1).view.pose).toBe("idle");
  });

  it("shakes it left and right for 0.7 seconds at the third tap within 0.7 seconds", () => {
    const buddy = start({ random: 1 }).tap().wait(100).tap().wait(100).tap();
    expect(buddy.view.pose).toBe("shake");
    const seen = new Set<number>([buddy.view.x]);
    buddy.wait(699, (view) => seen.add(view.x));
    expect([...seen].sort((a, b) => a - b)).toEqual([6, 10]);
    expect(buddy.wait(1).view.pose).toBe("idle");
    expect(start({ random: 1 }).tap().wait(400).tap().wait(400).tap().view.pose).toBe("happy");
  });

  it("is a press of under 400ms that moves no more than 6px", () => {
    expect(start().down(40, 720).wait(399).up(44, 724).view.pose).toBe("happy");
    expect(start().down(40, 720).wait(400).up(40, 720).view.pose).toBe("idle");
    expect(start().down(40, 720).wait(50).move(46, 720).view.pose).toBe("idle");
    expect(start().down(40, 720).wait(50).move(47, 720).view.pose).toBe("held");
  });

  it("ignores a second finger", () => {
    const buddy = start().down(40, 720);
    buddy.send({ type: "move", id: 2, point: { x: 300, y: 300 } }).send({ type: "up", id: 2, point: { x: 300, y: 300 } });
    expect(buddy.state.press?.id).toBe(1);
  });
});

describe("dragging", () => {
  it("follows the finger with the held face and sways by one pixel every 90ms", () => {
    const buddy = start().down(40, 720).move(140, 420);
    expect(buddy.view).toMatchObject({ pose: "held", face: { sheet: "held" }, y: 393 });
    const seen = [buddy.view.x];
    buddy.wait(180, (view) => seen.push(view.x));
    expect(seen).toEqual([107, 109, 107]);
  });

  it("stays under the top bar and never lower than its lowest place", () => {
    expect(start().down(40, 720).move(140, -300).view.y).toBe(72);
    expect(start().down(40, 720).move(140, 2000).view.y).toBe(693);
  });

  it("slides to the nearest side in five steps of 280ms, is startled for 450ms, and rests", () => {
    const buddy = start({ random: 1 }).drag({ x: 260, y: 400 });
    expect(buddy.state.place.side).toBe("right");
    const xs = [buddy.view.x];
    buddy.wait(279, (view) => xs.push(view.x));
    expect(xs).toEqual([228, 246, 264, 282, 300]);
    expect(buddy.wait(1).view).toMatchObject({ x: 318, pose: "concerned", face: { sheet: "concerned" } });
    expect(buddy.wait(449).view.pose).toBe("concerned");
    expect(buddy.wait(1).view.pose).toBe("idle");
    expect(start().drag({ x: 100, y: 400 }).wait(300).view.x).toBe(8);
  });

  it("lands above the record button at the right, and keeps its height at the left", () => {
    expect(start().drag({ x: 300, y: 830 }).wait(300).state.place).toEqual({ side: "right", ratio: 1 });
    expect(start().drag({ x: 300, y: 830 }).wait(1200).view.y).toBe(633);
    const { ratio } = start().drag({ x: 100, y: 400 }).state.place;
    expect(72 + ratio * (693 - 72)).toBeCloseTo(Math.round(400 - 33.5), 5);
  });

  it("goes back into the menu on the desktop", () => {
    expect(start({ layout: desktop, place: { side: "right", ratio: 0.5 } }).drag({ x: 500, y: 300 }).wait(1200).view.x).toBe(61);
  });

  it("lets go when the browser takes the pointer away", () => {
    const buddy = start().down(40, 720).move(300, 400).send({ type: "cancel", id: 1 });
    expect(buddy.state).toMatchObject({ press: null, drag: null, place: { side: "right" } });
  });
});

describe("hiding behind the edge", () => {
  it.each([["left", { x: -10, y: 400 }, -38], ["right", { x: 400, y: 400 }, 364]] as const)(
    "shows 40%% of the head at the %s and comes out at a tap", (side, to, x) => {
      const buddy = start({ random: 1 }).drag(to).wait(280);
      expect(buddy.state.place.side).toBe(side);
      expect(buddy.view).toMatchObject({ pose: "peeking", x });
      // Not startled, never asleep.
      expect(buddy.wait(20_000).view.pose).toBe("peeking");
      buddy.tap();
      expect(buddy.view).toMatchObject({ pose: "peekaboo", face: { sheet: "happy" } });
      expect(buddy.wait(280).view.x).toBe(side === "left" ? 8 : 318);
      expect(buddy.wait(419).view.pose).toBe("peekaboo");
      expect(buddy.wait(1).view.pose).toBe("idle");
    });

  it("takes more than half of it outside, or the finger at the very edge", () => {
    // Held near its left side, so that the finger reaches the edge first.
    expect(start().down(12, 720).move(4, 400).up(4, 400).state.peeking).toBe(true);
    expect(start().down(12, 720).move(5, 400).up(5, 400).state.peeking).toBe(false);
    expect(start({ layout: { ...phone, width: 391 } }).down(70, 720).move(36, 400).up(36, 400).state.peeking).toBe(false);
    expect(start({ layout: { ...phone, width: 391 } }).down(70, 720).move(29, 400).up(29, 400).state.peeking).toBe(true);
  });
});

describe("sleeping", () => {
  it("falls asleep after 15 seconds without input: no more timers, two dots beside the head", () => {
    const buddy = start({ random: 1 }).wait(14_999);
    expect(buddy.view.pose).toBe("idle");
    expect(buddy.wait(1).view).toMatchObject({ pose: "sleep", face: { sheet: "sleep" }, y: 693, dots: "right" });
    expect(nextBuddyTime(buddy.state, buddy.now)).toBeNull();
    expect(start({ place: { side: "right", ratio: 1 }, random: 1 }).wait(15_000).view.dots).toBe("left");
  });

  it("is kept awake by typing and scrolling, which do not wake it", () => {
    const buddy = start({ random: 1 }).wait(10_000).send({ type: "activity" }).wait(10_000);
    expect(buddy.view.pose).not.toBe("sleep");
    expect(buddy.wait(5000).send({ type: "activity" }).view.pose).toBe("sleep");
  });

  it("is startled for 350ms by a tap anywhere, then looks there", () => {
    const buddy = start({ random: 1 }).wait(15_000).down(300, 100, false);
    expect(buddy.view).toMatchObject({ pose: "startled", face: { sheet: "concerned" } });
    expect(buddy.wait(349).view.pose).toBe("startled");
    expect(buddy.wait(1).view.face).toEqual({ sheet: "look", look: 2 });
    expect(buddy.wait(1599).view.face).toEqual({ sheet: "look", look: 2 });
    expect(buddy.wait(1).view.face).toEqual({ sheet: "look", look: 4 });
  });
});

describe("speaking", () => {
  it("says something of the page at every tap, a new sentence each time", () => {
    const buddy = start().tap();
    const { said } = buddy.state;
    expect(said).toEqual({ about: "page" });
    buddy.wait(3000);
    expect(buddy.state.said).toBe(said);
    expect(buddy.tap().state.said).not.toBe(said);
    expect(buddy.state.said).toEqual(said);
  });

  it("only wakes up at a tap while asleep, with the startled face", () => {
    const buddy = start({ random: 1 }).wait(15_000).tap();
    expect(buddy.state.said).toBeNull();
    expect(buddy.view.pose).toBe("startled");
    expect(buddy.wait(400).tap().state.said).toEqual({ about: "page" });
  });

  it("says nothing at a long press, at a tap elsewhere or when it is called out from behind the edge", () => {
    expect(start().down(40, 720).wait(400).up(40, 720).state.said).toBeNull();
    expect(start().down(300, 100, false).up(300, 100).state.said).toBeNull();
    const peeking = start().drag({ x: 395, y: 400 }).wait(300);
    expect(peeking.tap().state).toMatchObject({ peeking: false, said: null });
  });

  it("is cut off by a drag and by whatever covers the page", () => {
    const dragged = start().tap().down(40, 720);
    expect(dragged.state.said).not.toBeNull();
    expect(dragged.move(80, 600).state.said).toBeNull();
    expect(start().tap().send({ type: "cover", covered: true }).state.said).toBeNull();
  });

  it("says that a record is saved when it cheers, not before", () => {
    const buddy = start().send({ type: "recorded" }).wait(600).send({ type: "cover", covered: true }).wait(2000);
    expect(buddy.state.said).toBeNull();
    expect(buddy.send({ type: "cover", covered: false }).state.said).toEqual({ about: "saved" });
  });
});

describe("a saved record", () => {
  it("is cheered with two hops for 1.6 seconds, once the record animation has ended", () => {
    const buddy = start({ random: 1 }).send({ type: "recorded" }).wait(600).send({ type: "cover", covered: true }).wait(2000);
    expect(buddy.view.pose).toBe("idle");
    buddy.send({ type: "cover", covered: false });
    expect(buddy.view.pose).toBe("recorded");
    const ys = [buddy.view.y];
    buddy.wait(1599, (view) => ys.push(view.y));
    const hops = ys.map((y) => (y < 693 ? "^" : ".")).join("").match(/\^+/g);
    expect(hops).toHaveLength(2);
    expect(Math.min(...ys)).toBe(693 - 14);
    expect(buddy.view.pose).toBe("recorded");
    expect(buddy.wait(1).view.pose).toBe("idle");
  });

  it("is cheered without it as well, and wakes Mimiku", () => {
    const buddy = start({ random: 1 }).wait(15_000).send({ type: "recorded" });
    expect(buddy.wait(649).view.pose).toBe("sleep");
    expect(buddy.wait(1).view.pose).toBe("recorded");
  });
});

describe("reduced motion", () => {
  it("changes the expression and never the place", () => {
    const calm = () => start({ calm: true, random: 0 });
    const still = (buddy: ReturnType<typeof start>, length: number) => {
      const seen = new Set([`${buddy.view.x},${buddy.view.y}`]);
      const sheets = new Set<string>([JSON.stringify(buddy.view.face)]);
      buddy.wait(length, (view) => { seen.add(`${view.x},${view.y}`); sheets.add(JSON.stringify(view.face)); });
      expect([...seen]).toHaveLength(1);
      return [...sheets].join();
    };
    expect(still(calm(), 14_000)).toContain("blink");
    expect(still(calm().down(300, 100, false), 1000)).toContain('"look":2');
    // The second happy frame is the first one drawn higher.
    expect(still(calm().tap(), 899)).toBe('{"sheet":"happy","frame":0}');
    expect(still(calm().tap().tap().tap(), 699)).toBe('{"sheet":"happy","frame":0}');
    expect(still(calm().send({ type: "recorded" }).wait(650), 1500)).toBe('{"sheet":"happy","frame":0}');
    expect(still(calm().down(40, 720).move(140, 420), 1000)).toBe('{"sheet":"held"}');
    const asleep = calm();
    expect(still(asleep, 16_000)).toContain("sleep");
    expect(asleep.view.dots).toBeNull();
  });

  it("lets go right at the side, comes out without sliding, and can be switched on at any time", () => {
    const buddy = start({ calm: true }).drag({ x: 260, y: 400 });
    expect(buddy.view).toMatchObject({ x: 318, pose: "concerned" });
    buddy.wait(500).drag({ x: 395, y: 400 });
    expect(buddy.view).toMatchObject({ x: 364, pose: "peeking" });
    expect(buddy.tap().view).toMatchObject({ x: 318, pose: "peekaboo" });
    const sliding = start().drag({ x: 260, y: 400 }).send({ type: "calm", calm: true });
    expect(sliding.view.x).toBe(318);
  });
});

describe("out of sight", () => {
  it("has no timer, and comes back at the same place", () => {
    const buddy = start({ place: { side: "right", ratio: 0.25 } });
    const { x, y } = buddy.view;
    buddy.send({ type: "cover", covered: true });
    expect(nextBuddyTime(buddy.state, buddy.now)).toBeNull();
    buddy.wait(60_000).send({ type: "cover", covered: false });
    expect(buddy.view).toMatchObject({ x, y, pose: "idle" });
  });

  it("drops a drag at the nearest side", () => {
    const buddy = start().down(40, 720).move(300, 400).send({ type: "cover", covered: true });
    expect(buddy.state).toMatchObject({ press: null, drag: null, place: { side: "right" } });
  });
});

it("keeps its side and its share of the height when the window changes", () => {
  const buddy = start({ place: { side: "right", ratio: 0.5 } });
  buddy.send({ type: "layout", layout: { ...phone, width: 844, height: 390, x: { left: 8, right: 772 }, bottom: { left: 239, right: 179 } } });
  expect(buddy.view).toMatchObject({ x: 772, y: Math.round(72 + (179 - 72) / 2) });
  // No room at all: under the top bar.
  buddy.send({ type: "layout", layout: { ...phone, bottom: { left: 10, right: -50 } } });
  expect(buddy.view.y).toBe(72);
});

describe("room at the end of the page", () => {
  const room = (layout: BuddyLayout, place: BuddyPlace, strip = 152) => buddyClearance({ layout, place }, strip, 16);
  it("reaches above Mimiku where it stands at the foot of the content", () => {
    expect(room(phone, { side: "left", ratio: 1 })).toBe(844 - 693 + 16);
    expect(room(phone, { side: "right", ratio: 1 })).toBe(844 - 633 + 16);
    expect(room(desktop, { side: "right", ratio: 1 }, 92)).toBe(800 - 593 + 16);
  });
  it("is not needed in the desktop menu or further up", () => {
    expect(room(desktop, { side: "left", ratio: 1 }, 92)).toBe(0);
    expect(room(phone, { side: "left", ratio: 0.5 })).toBe(0);
    expect(room(phone, { side: "right", ratio: 0.8 })).toBe(0);
  });
});
