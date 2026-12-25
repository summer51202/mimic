import { expect, it } from "vitest";

import { placeSpeech } from "./buddy-speech";

const mimiku = (left: number, top: number) => ({ left, top, width: 64, height: 67 });
const bubble = { width: 180, height: 39 };
const place = (left: number, top: number, size = bubble, width = 390) => placeSpeech(mimiku(left, top), size, width, 72);

it("stands above the head; the pointer changes sides with Mimiku", () => {
  expect(place(8, 693)).toEqual({ left: 12, top: 693 - 20 - 39, side: "left", below: false, tail: 28 });
  expect(place(318, 633)).toEqual({ left: 378 - 180, top: 633 - 20 - 39, side: "right", below: false, tail: 28 });
});

it("stays 8px inside the window and still points at the head", () => {
  // The widest bubble on the narrowest phone, Mimiku a little left of the middle.
  expect(place(110, 400, { width: 236, height: 59 }, 320)).toMatchObject({ left: 76, side: "left", tail: 66 });
  // Half behind the edge.
  expect(place(-38, 400)).toMatchObject({ left: 8, tail: 11 });
  expect(place(364, 400)).toMatchObject({ left: 390 - 8 - 180, tail: 11 });
});

it("goes below Mimiku where the room above is too low", () => {
  expect(place(8, 131)).toMatchObject({ below: false, top: 72 });
  expect(place(8, 130)).toMatchObject({ below: true, top: 130 + 67 + 20 });
});
