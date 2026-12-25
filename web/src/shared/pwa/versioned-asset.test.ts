import { createHash } from "node:crypto";
import { expect, it } from "vitest";

import { keepOnlyOwnVersion, versionedUrl } from "./versioned-asset";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const request = (path: string) => new Request(`https://mimic.test${path}`);

it("gives other content another address", () => {
  expect(versionedUrl("/a.png", hash("one"))).toBe(`/a.png?v=${hash("one").slice(0, 8)}`);
  expect(versionedUrl("/a.png", hash("one"))).not.toBe(versionedUrl("/a.png", hash("two")));
});

it("keeps an answer only under the version it really is", async () => {
  const address = request(versionedUrl("/a.png", hash("new")));
  const right = new Response("new");
  expect(await keepOnlyOwnVersion({ request: address, response: right })).toBe(right);
  expect(await right.text()).toBe("new");
  expect(await keepOnlyOwnVersion({ request: address, response: new Response("old") })).toBeNull();
});

it("keeps files without a version as before, and no failed answers", async () => {
  const plain = new Response("x");
  expect(await keepOnlyOwnVersion({ request: request("/a.png"), response: plain })).toBe(plain);
  expect(await keepOnlyOwnVersion({ request: request("/a.png"), response: new Response("x", { status: 404 }) })).toBeNull();
});
