import { act, cleanup, screen } from "@testing-library/react";
import { render } from "@/test/render-with-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));
vi.mock("@serwist/window", () => ({
  // A registration that already has a waiting worker: the "new version" case.
  Serwist: class {
    addEventListener() {}
    removeEventListener() {}
    messageSkipWaiting() {}
    register() { return Promise.resolve({ waiting: {}, update: () => Promise.resolve() }); }
  },
}));

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.resetModules();
  delete window.serwist;
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { controller: {} } });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({
    matches: false, addEventListener() {}, removeEventListener() {},
  }) });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

async function renderAt(path: string) {
  pathname.value = path;
  const { RegisterServiceWorker } = await import("./register-service-worker");
  await act(async () => { render(<RegisterServiceWorker />); });
}

it.each(["/", "/login", "/register", "/features", "/invite/ABCD-EFGH"])("never shows the update notice on the public page %s", async (path) => {
  await renderAt(path);
  expect(screen.queryByRole("button", { name: "更新" })).not.toBeInTheDocument();
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
});

it("still shows the update notice inside the signed-in app", async () => {
  await renderAt("/app/tasks");
  expect(await screen.findByRole("complementary")).toBeInTheDocument();
});
