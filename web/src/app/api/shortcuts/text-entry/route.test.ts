import { beforeEach, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined }) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));
import { GET } from "./route";
import { safeReturnTo } from "@/shared/navigation/safe-return-to";

const target = "/app/personal?quick=1&entry=text";
beforeEach(() => jar.clear());

it("opens the sentence directly with a session", async () => {
  jar.set("mimic_access", "aaa.bbb.ccc");
  await expect(GET()).rejects.toThrow(new Error(target));
});

it("comes back to the sentence after a login", async () => {
  await expect(GET()).rejects.toThrow(new Error(`/login?returnTo=${encodeURIComponent(target)}`));
  jar.set("mimic_refresh", "refresh");
  // The proxy has renewed the session, or will say on the page that the API does not answer.
  await expect(GET()).rejects.toThrow(new Error(target));
  expect(safeReturnTo(target, "/app")).toBe(target);
});
