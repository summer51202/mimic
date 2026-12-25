import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { render } from "@/test/render-with-intl";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppClientError, appFetch } from "@/shared/api/app-fetch";

import { SettingsForm } from "./settings-form";

vi.mock("@/shared/api/app-fetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/api/app-fetch")>()),
  appFetch: vi.fn(),
}));

const appFetchMock = vi.mocked(appFetch);
// The profile notice comes first; the language section keeps its own status region (V16).
const profileNotice = () => screen.getAllByRole("status")[0];
const profile = {
  id: "user-1",
  mimic_id: "MIMIC-2345-6789",
  email: "edward@example.com",
  display_name: "Edward",
  locale: "zh-TW",
  timezone: "Asia/Taipei",
  avatar_class: null,
  avatar_prompt_dismissed: false,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => appFetchMock.mockReset());

describe("SettingsForm", () => {
  it("saves the main currency with the profile, and only when it changed", async () => {
    const user = userEvent.setup();
    appFetchMock.mockResolvedValue({ data: profile });
    render(<SettingsForm profile={profile} mainCurrency="TWD" />);
    const select = screen.getByRole("combobox", { name: "我的主要幣別" });
    expect(select).toHaveValue("TWD");
    expect(select).toHaveAccessibleDescription("分析頁換算總額時用這個幣別");
    expect(within(select).getAllByRole("option")).toHaveLength(8);
    expect(within(select).getByRole("option", { name: /\(JPY\)$/ })).toHaveTextContent(/^日圓 \(JPY\)$/);

    await user.click(screen.getByRole("button", { name: "儲存變更" }));
    await waitFor(() => expect(profileNotice()).toHaveTextContent("已儲存個人資料。"));
    expect(appFetchMock).toHaveBeenCalledTimes(1);

    await user.selectOptions(select, "JPY");
    await user.click(screen.getByRole("button", { name: "儲存變更" }));
    await waitFor(() => expect(appFetchMock).toHaveBeenCalledTimes(3));
    expect(appFetchMock).toHaveBeenLastCalledWith("/api/app/me/preferences/money", { body: JSON.stringify({ main_currency: "JPY" }), method: "PATCH" });
  });

  it("offers no main currency when it could not be read", () => {
    render(<SettingsForm profile={profile} />);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows immutable account identity and only edits display name", () => {
    render(<SettingsForm profile={profile} />);

    expect(screen.getByLabelText("電子郵件")).toHaveValue(profile.email);
    expect(screen.getByLabelText("電子郵件")).toHaveAttribute("readonly");
    expect(screen.getByText(profile.mimic_id)).toBeVisible();
    expect(screen.getByLabelText("顯示名稱")).toHaveValue("Edward");
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
  });

  it("saves one trimmed display-name update", async () => {
    const user = userEvent.setup();
    appFetchMock.mockResolvedValueOnce({
      data: { ...profile, display_name: "Edward Lee" },
    });
    render(<SettingsForm profile={profile} />);

    await user.clear(screen.getByLabelText("顯示名稱"));
    await user.type(screen.getByLabelText("顯示名稱"), "  Edward Lee  ");
    await user.click(screen.getByRole("button", { name: "儲存變更" }));

    await waitFor(() => expect(profileNotice()).toHaveTextContent("已儲存個人資料。"));
    expect(appFetchMock).toHaveBeenCalledWith("/api/app/me", {
      body: JSON.stringify({ display_name: "Edward Lee" }),
      method: "PATCH",
    });
    expect(screen.getByLabelText("顯示名稱")).toHaveValue("Edward Lee");
  });

  it("locks duplicate saves while the update is pending", async () => {
    const user = userEvent.setup();
    appFetchMock.mockReturnValueOnce(new Promise(() => undefined));
    render(<SettingsForm profile={profile} />);

    const save = screen.getByRole("button", { name: "儲存變更" });
    await user.click(save);
    expect(await screen.findByRole("button", { name: "儲存中..." })).toBeDisabled();
    await user.click(save);

    expect(appFetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps invalid or failed edits focused and editable", async () => {
    const user = userEvent.setup();
    render(<SettingsForm profile={profile} />);
    const input = screen.getByLabelText("顯示名稱");

    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "儲存變更" }));
    expect(input).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "請輸入 1 至 100 個字元的顯示名稱。",
    );
    expect(appFetchMock).not.toHaveBeenCalled();

    await user.type(input, "New name");
    appFetchMock.mockRejectedValueOnce(new Error("offline"));
    await user.click(screen.getByRole("button", { name: "儲存變更" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "服務暫時無法使用，咪咪庫已保留你的修改。",
    );
    expect(input).toHaveValue("New name");
  });

  it("explains an expired session without losing the edit", async () => {
    const user = userEvent.setup();
    appFetchMock.mockRejectedValueOnce(
      new AppClientError(401, "SESSION_REQUIRED"),
    );
    render(<SettingsForm profile={profile} />);

    await user.type(screen.getByLabelText("顯示名稱"), " Lee");
    await user.click(screen.getByRole("button", { name: "儲存變更" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "登入已過期，請重新登入後再試。",
    );
    expect(screen.getByLabelText("顯示名稱")).toHaveValue("Edward Lee");
  });

  it("copies the exact Mimic ID", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<SettingsForm profile={profile} />);

    await user.click(screen.getByRole("button", { name: "複製 ID" }));

    expect(writeText).toHaveBeenCalledWith(profile.mimic_id);
    expect(profileNotice()).toHaveTextContent("已複製 Mimic ID。");
  });

  it("selects and focuses the Mimic ID when clipboard is unavailable", async () => {
    const user = userEvent.setup();
    const range = { selectNodeContents: vi.fn() } as unknown as Range;
    const selection = {
      addRange: vi.fn(),
      removeAllRanges: vi.fn(),
    } as unknown as Selection;
    vi.stubGlobal("navigator", {});
    vi.spyOn(document, "createRange").mockReturnValue(range);
    vi.spyOn(window, "getSelection").mockReturnValue(selection);
    render(<SettingsForm profile={profile} />);
    const identity = screen.getByText(profile.mimic_id);

    await user.click(screen.getByRole("button", { name: "複製 ID" }));

    expect(range.selectNodeContents).toHaveBeenCalledWith(identity);
    expect(selection.addRange).toHaveBeenCalledWith(range);
    expect(identity).toHaveFocus();
    expect(profileNotice()).toHaveTextContent(
      "已選取 Mimic ID，請從頁面複製。",
    );
  });

  it("falls back to selecting the Mimic ID when clipboard permission is denied", async () => {
    const user = userEvent.setup();
    const range = { selectNodeContents: vi.fn() } as unknown as Range;
    const selection = {
      addRange: vi.fn(),
      removeAllRanges: vi.fn(),
    } as unknown as Selection;
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    vi.spyOn(document, "createRange").mockReturnValue(range);
    vi.spyOn(window, "getSelection").mockReturnValue(selection);
    render(<SettingsForm profile={profile} />);
    const identity = screen.getByText(profile.mimic_id);

    await user.click(screen.getByRole("button", { name: "複製 ID" }));

    expect(selection.addRange).toHaveBeenCalledWith(range);
    expect(identity).toHaveFocus();
    expect(profileNotice()).toHaveTextContent(
      "已選取 Mimic ID，請從頁面複製。",
    );
  });

  it("signs out once and navigates only after local logout succeeds", async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();
    appFetchMock.mockResolvedValueOnce({ ok: true });
    render(<SettingsForm profile={profile} onLogout={onLogout} />);

    await user.click(screen.getByRole("button", { name: "登出" }));

    await waitFor(() => expect(onLogout).toHaveBeenCalledWith("/login"));
    expect(appFetchMock).toHaveBeenCalledWith("/api/auth/logout", {
      method: "POST",
    });
  });

  it("keeps Settings available when local logout fails", async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();
    appFetchMock.mockRejectedValueOnce(new Error("offline"));
    render(<SettingsForm profile={profile} onLogout={onLogout} />);

    await user.click(screen.getByRole("button", { name: "登出" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "目前無法登出，請再試一次。",
    );
    expect(onLogout).not.toHaveBeenCalled();
  });
});

describe("SettingsForm class section (Phase Avatar)", () => {
  it("switches language at once, apart from the profile form, keeping unsaved input", async () => {
    const user = userEvent.setup();
    appFetchMock.mockResolvedValueOnce({ locale: "en", synced: true });
    render(<SettingsForm profile={profile} />);

    const language = screen.getByRole("region", { name: "語言" });
    const profileSection = screen.getByRole("region", { name: "個人資料" });
    expect(profileSection).toContainElement(screen.getByRole("button", { name: "儲存變更" }));
    expect(language).not.toContainElement(screen.getByRole("button", { name: "儲存變更" }));
    expect(language).toHaveTextContent("選擇後會立即切換，不需要按「儲存變更」。");
    expect(within(language).getByRole("status")).toBeEmptyDOMElement();

    await user.clear(screen.getByLabelText("顯示名稱"));
    await user.type(screen.getByLabelText("顯示名稱"), "未儲存");
    await user.click(screen.getByRole("radio", { name: "English" }));

    await waitFor(() => expect(appFetchMock).toHaveBeenCalledWith("/api/locale", { body: JSON.stringify({ locale: "en" }), method: "POST" }));
    expect(appFetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("顯示名稱")).toHaveValue("未儲存");
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
  });

  it("says so in the status region when the language cannot be changed", async () => {
    const user = userEvent.setup();
    appFetchMock.mockRejectedValueOnce(new AppClientError(503, "SERVICE_UNAVAILABLE"));
    render(<SettingsForm profile={profile} />);
    await user.click(screen.getByRole("radio", { name: "日本語" }));
    const language = screen.getByRole("region", { name: "語言" });
    await waitFor(() => expect(within(language).getByRole("status")).toHaveTextContent("目前無法切換語言，請再試一次。"));
    expect(screen.getByRole("radio", { name: "中文（繁體）" })).toBeChecked();
  });

  it("shows a neutral slot before a class is chosen", () => {
    const { container } = render(<SettingsForm profile={{ ...profile, avatar_class: null, avatar_prompt_dismissed: true }} />);
    expect(screen.getByRole("heading", { name: "職業" })).toBeVisible();
    expect(screen.getByText("尚未選擇")).toBeVisible();
    expect(container.querySelector('[data-avatar-slot="empty"]')).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryAllByRole("img")).toEqual([]);
    expect(screen.getByRole("button", { name: "選擇職業" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "更改職業" })).not.toBeInTheDocument();
  });

  it("changes the class with 取消 instead of 之後再說", async () => {
    const user = userEvent.setup();
    appFetchMock.mockResolvedValueOnce({ data: { ...profile, avatar_class: "rogue", avatar_prompt_dismissed: false } });
    const { container } = render(<SettingsForm profile={{ ...profile, avatar_class: "mage", avatar_prompt_dismissed: false }} />);

    expect(screen.getByText("法師")).toBeVisible();
    expect(container.querySelector('[data-avatar-slot="mage"]')).toHaveAttribute("src", "/pixel-ui/v1/avatars/mage-portrait.png");
    await user.click(screen.getByRole("button", { name: "更改職業" }));
    expect(screen.getByRole("button", { name: "取消" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "之後再說" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "盜賊" }));
    await user.click(screen.getByRole("button", { name: "決定" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(appFetchMock).toHaveBeenCalledWith("/api/app/me", { method: "PATCH", body: JSON.stringify({ avatar_class: "rogue" }) });
    expect(screen.getByText("盜賊")).toBeVisible();
  });

  it("keeps the choice about Mimiku on this device, at once and without a request", async () => {
    const user = userEvent.setup();
    appFetchMock.mockClear();
    const { unmount } = render(<SettingsForm profile={profile} />);
    const box = screen.getByRole("checkbox", { name: "在這台裝置顯示 Mimiku 小幫手" });
    expect(box).toBeChecked();
    expect(box.closest("form")).toBeNull();
    await user.click(box);
    expect(box).not.toBeChecked();
    unmount();
    render(<SettingsForm profile={profile} />);
    const again = screen.getByRole("checkbox", { name: "在這台裝置顯示 Mimiku 小幫手" });
    expect(again).not.toBeChecked();
    await user.click(again);
    expect(again).toBeChecked();
    expect(localStorage.getItem("mimic.buddy.hidden")).toBeNull();
    expect(appFetchMock).not.toHaveBeenCalled();
  });

  it("keeps whether Mimiku speaks at a saved record on this device, on at first", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SettingsForm profile={profile} />);
    const name = "Mimiku 記好帳時說一句";
    expect(screen.getByRole("checkbox", { name })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name }));
    expect(localStorage.getItem("mimic.buddy.quiet")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "在這台裝置顯示 Mimiku 小幫手" })).toBeChecked();
    unmount();
    render(<SettingsForm profile={profile} />);
    expect(screen.getByRole("checkbox", { name })).not.toBeChecked();
    await user.click(screen.getByRole("checkbox", { name }));
    expect(localStorage.getItem("mimic.buddy.quiet")).toBeNull();
  });
});
