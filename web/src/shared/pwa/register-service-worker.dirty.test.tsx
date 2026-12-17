import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type FormEvent, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { render } from "@/test/render-with-intl";
import { AppClientError, appFetch } from "@/shared/api/app-fetch";
import { SettingsForm } from "@/features/settings/settings-form";
import { PixelDialog } from "@/shared/ui/pixel-dialog";
import { markFormSaved } from "./form-dirty";

// Fix round 3: the update button was disabled for good after the reader only moved around (a
// controlled select keeps `defaultSelected`, and nothing re-read the state after a submit, a dialog
// closing or a new page). These tests drive the real notice through those moves.

const pathname = vi.hoisted(() => ({ value: "/app" }));
const skipWaiting = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => pathname.value,
}));
vi.mock("@/shared/api/app-fetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/api/app-fetch")>()),
  appFetch: vi.fn(),
}));
const appFetchMock = vi.mocked(appFetch);
vi.mock("@serwist/window", () => ({
  Serwist: class {
    addEventListener() {}
    removeEventListener() {}
    messageSkipWaiting() { skipWaiting(); }
    register() { return Promise.resolve({ waiting: {}, update: () => Promise.resolve() }); }
  },
}));

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.resetModules();
  skipWaiting.mockReset();
  appFetchMock.mockReset();
  pathname.value = "/app";
  delete window.serwist;
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { controller: {} } });
  Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({
    matches: false, addEventListener() {}, removeEventListener() {},
  }) });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

/** A page like Home / 我的寶箱: navigation controls outside any form, and the record dialog. */
function Page({ onPage = true, saves = true }: { onPage?: boolean; saves?: boolean }) {
  const [chest, setChest] = useState("a");
  const [month, setMonth] = useState("2026-12");
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("Ed");
  function save(event: FormEvent) {
    event.preventDefault();
    setAmount("");
    setOpen(false);
  }
  if (!onPage) return <p>other page</p>;
  return <main>
    <nav aria-label="context"><a href="/app?group=g" aria-current="page">group</a></nav>
    <label>chest<select value={chest} onChange={(event) => setChest(event.target.value)}>
      <option value="a">A</option><option value="b">B</option>
    </select></label>
    <label>month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
    <form aria-label="profile" onSubmit={(event) => { event.preventDefault(); if (saves) markFormSaved(event.currentTarget); }}>
      <label>name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>ignored<input data-dirty-ignore="" defaultValue="" /></label>
      <button type="submit">save profile</button>
    </form>
    <button type="button" onClick={() => setOpen(true)}>record</button>
    <PixelDialog open={open} title="record" onClose={() => setOpen(false)}>
      <form onSubmit={save}>
        <label>amount<input value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <button type="submit">save</button>
      </form>
    </PixelDialog>
  </main>;
}

async function renderApp(onPage = true, saves = true) {
  const { RegisterServiceWorker } = await import("./register-service-worker");
  const view = (page: boolean) => <><Page onPage={page} saves={saves} /><RegisterServiceWorker /></>;
  let result!: ReturnType<typeof render>;
  await act(async () => { result = render(view(onPage)); });
  await screen.findByRole("complementary");
  return { rerender: (page: boolean) => result.rerender(view(page)) };
}

const updateButton = () => screen.getByRole("button", { name: "更新" });
const expectReady = () => waitFor(() => {
  expect(updateButton()).toBeEnabled();
  expect(screen.getByText("新版本已準備好，更新後就能使用。")).toBeInTheDocument();
});
const expectHeld = () => waitFor(() => {
  expect(updateButton()).toBeDisabled();
  expect(screen.getByText("先保留目前輸入內容，完成或清空表單後再更新。")).toBeInTheDocument();
});

describe("PWA update notice and unsent input", () => {
  it("stays updatable after the chest picker, the month field and the context links", async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.selectOptions(screen.getByLabelText("chest"), "b");
    await user.selectOptions(screen.getByLabelText("chest"), "a");
    await user.selectOptions(screen.getByLabelText("chest"), "b");
    await user.clear(screen.getByLabelText("month"));
    await user.type(screen.getByLabelText("month"), "2026-11");
    await user.click(screen.getByRole("link", { name: "group" }));
    await user.type(screen.getByLabelText("ignored"), "x");
    await expectReady();
    await user.click(updateButton());
    expect(skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("holds while the record dialog has input, and frees after it is sent", async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole("button", { name: "record" }));
    await user.type(screen.getByLabelText("amount"), "120");
    await expectHeld();
    await user.click(updateButton());
    expect(skipWaiting).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "save" }));
    await expectReady();
  });

  it("frees after the record dialog is closed without sending", async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole("button", { name: "record" }));
    await user.type(screen.getByLabelText("amount"), "120");
    await expectHeld();
    await user.click(screen.getByRole("button", { name: "關閉對話框" }));
    await expectReady();
  });

  it("frees when the reader clears what they typed", async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole("button", { name: "record" }));
    await user.type(screen.getByLabelText("amount"), "1");
    await expectHeld();
    await user.clear(screen.getByLabelText("amount"));
    await expectReady();
  });

  it("holds for an edited page form until it is saved, and again after a new edit", async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.type(screen.getByLabelText("name"), "!");
    await expectHeld();
    await user.click(screen.getByRole("button", { name: "save profile" }));
    await expectReady();
    await user.type(screen.getByLabelText("name"), "?");
    await expectHeld();
  });

  // Fix round 4: a submit alone no longer frees the notice; only a successful send does.
  it("keeps holding a page form whose send did not succeed", async () => {
    const user = userEvent.setup();
    await renderApp(true, false);
    await user.type(screen.getByLabelText("name"), "!");
    await expectHeld();
    await user.click(screen.getByRole("button", { name: "save profile" }));
    await expectHeld();
  });

  it("holds after the settings page fails to save, and frees once it saves", async () => {
    const user = userEvent.setup();
    const { RegisterServiceWorker } = await import("./register-service-worker");
    const profile = { id: "user-1", mimic_id: "MIMIC-2345-6789", email: "edward@example.com", display_name: "Edward",
      locale: "zh-TW", timezone: "Asia/Taipei", avatar_class: null, avatar_prompt_dismissed: false };
    await act(async () => { render(<><SettingsForm profile={profile} /><RegisterServiceWorker /></>); });
    await screen.findByRole("complementary");
    await user.type(screen.getByLabelText("顯示名稱"), " Lee");
    await expectHeld();
    appFetchMock.mockRejectedValueOnce(new AppClientError(503, "UPSTREAM_UNAVAILABLE"));
    await user.click(screen.getByRole("button", { name: "儲存變更" }));
    await waitFor(() => expect(appFetchMock).toHaveBeenCalledTimes(1));
    await expectHeld();
    appFetchMock.mockResolvedValueOnce({ data: { ...profile, display_name: "Edward Lee" } });
    await user.click(screen.getByRole("button", { name: "儲存變更" }));
    await expectReady();
    await user.type(screen.getByLabelText("顯示名稱"), "!");
    await expectHeld();
  });

  it("frees after moving to another page", async () => {
    const user = userEvent.setup();
    const { rerender } = await renderApp();
    await user.type(screen.getByLabelText("name"), "!");
    await expectHeld();
    pathname.value = "/app/tasks";
    await act(async () => { rerender(false); });
    await expectReady();
  });
});
