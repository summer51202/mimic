import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { render } from "@/test/render-with-intl";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppClientError, appFetch } from "@/shared/api/app-fetch";
import type { GroupDetail, Member } from "@/shared/api/domain-contracts";

import { ArchiveEmptyGroupDialog } from "./archive-empty-group-dialog";
import { GroupDetailView } from "./group-detail";
import { GroupList } from "./group-list";
import { LeaveGroupDialog } from "./leave-group-dialog";
import { MemberRoster } from "./member-roster";

vi.mock("@/shared/api/app-fetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/api/app-fetch")>()),
  appFetch: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const appFetchMock = vi.mocked(appFetch);

const group: GroupDetail = {
  id: "g1",
  name: "我們的生活基金",
  group_type: "couple",
  default_currency: "TWD",
  status: "active",
  role: "owner",
  current_user_id: "u1",
};

const members: Member[] = [
  { user_id: "u1", display_name: "小明", mimic_id: "MIMIC-2345-6789", role: "owner", status: "active", avatar_class: "bard" },
  { user_id: "u2", display_name: "小美", mimic_id: "MIMIC-ABCD-EFGH", role: "member", status: "active", avatar_class: null },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  appFetchMock.mockReset();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.removeAttribute("open");
    },
  });
});

describe("group detail actions", () => {
  it("renders each member's own class or a neutral slot, with literal role labels", () => {
    const { container } = render(<GroupDetailView group={group} members={members} />);

    expect(screen.getByRole("heading", { name: "我們的生活基金" })).toBeVisible();
    expect(screen.getByText("擁有者")).toBeVisible();
    expect(screen.getByText("成員", { selector: "span" })).toBeVisible();
    expect(screen.getByText("MIMIC-2345-6789")).toBeVisible();
    expect(screen.getByText("MIMIC-ABCD-EFGH")).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const [avatar, ...others] = screen.getAllByRole("img");
    expect(others).toEqual([]);
    expect(avatar).toHaveAccessibleName("小明（吟遊詩人）");
    expect(avatar).toHaveAttribute("data-pixel-avatar");
    expect(avatar).toHaveAttribute("src", "/pixel-ui/v1/avatars/bard-portrait.png");
    expect(avatar).toHaveAttribute("width", "48");
    // A member without a class (or an API that does not send one) never borrows a portrait.
    const empty = container.querySelector('[data-avatar-slot="empty"]');
    expect(empty).toHaveAttribute("aria-hidden", "true");
    expect(empty?.closest("li")).toHaveTextContent("小美（尚未選擇職業）");
    expect(container.innerHTML).not.toMatch(/avatar-0\d\.png/);
  });

  it("assigns long group and member names to explicit text owners", () => {
    const longName = "N".repeat(255);
    const unbrokenName = "UNBROKEN_".repeat(30);

    render(
      <>
        <GroupList groups={[{ ...group, name: longName }]} />
        <MemberRoster members={[{ ...members[0], display_name: unbrokenName }]} />
      </>,
    );

    const groupName = screen.getByText(longName);
    const memberName = screen.getByText(unbrokenName);
    const memberMimicId = screen.getByText("MIMIC-2345-6789");
    expect(groupName).toHaveAttribute("data-contain-text");
    expect(groupName.className).toMatch(/groupName/);
    expect(memberName).toHaveAttribute("data-contain-text");
    expect(memberName.className).toMatch(/memberName/);
    expect(memberName.parentElement?.className).toMatch(/memberMeta/);
    expect(memberMimicId).toHaveAttribute("data-contain-text");
    expect(memberMimicId.className).toMatch(/memberMimicId/);
    expect(groupName.closest("[data-frame]")).toHaveAttribute("data-frame", "group-list");
    expect(memberName.closest("[data-frame]")).not.toBeNull();
  });

  it("makes the whole list card one link to the group, with a separate chests button", () => {
    render(<GroupList groups={[group]} />);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/app/groups/g1", "/app?group=g1"]);
    expect(links[1]).toHaveTextContent("開啟群組寶箱");
    expect(links[1]).toHaveClass("pixel-button");
    expect(links[0].contains(links[1]) || links[1].contains(links[0])).toBe(false);
  });

  it("contains an unbroken group detail title in its header owner", () => {
    const unbrokenName = "W".repeat(100);

    render(
      <GroupDetailView
        group={{ ...group, name: unbrokenName }}
        members={members}
      />,
    );

    const title = screen.getByRole("heading", { name: unbrokenName });
    expect(title).toHaveAttribute("data-contain-text");
    expect(title.className).toMatch(/groupName/);
    expect(title.closest("[data-frame]")).toHaveAttribute(
      "data-frame",
      "group-detail-header",
    );
  });

  it("uses financial spaces as the group product entry without a legacy Fund panel", () => {
    const shared = { id: "10000000-0000-4000-8000-000000000001", name: "旅行分帳", access: "PARTICIPANT" as const,
      mode: "SHARED_EXPENSES" as const, status: "ACTIVE" as const, currency: "TWD", timezone: "Asia/Taipei",
      opened_on: "2026-09-01", group_id: "10000000-0000-4000-8000-000000000002", owner_user_id: null,
      role: "MANAGER" as const, version: 1, first_formal_record_at: null };
    render(<GroupDetailView group={group} members={members} sharedSpaces={[shared]} />);
    expect(screen.getByRole("heading", { name: "共同分帳" })).toBeVisible();
    expect(screen.getByRole("link", { name: /旅行分帳/ })).toHaveAttribute("href", `/app/spaces/${shared.id}`);
    expect(screen.queryByRole("heading", { name: "Funds" })).not.toBeInTheDocument();
  });

  it("renames a group with a PATCH payload and refresh callback", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    appFetchMock.mockResolvedValueOnce({ data: { ...group, name: "新寶庫" } });

    render(
      <GroupDetailView group={group} members={members} onRefresh={onRefresh} />,
    );

    await user.click(screen.getByRole("button", { name: "重新命名" }));
    expect(screen.getByRole("dialog", { name: "重新命名群組" })).toBeVisible();
    await user.clear(screen.getByLabelText("群組名稱"));
    await user.type(screen.getByLabelText("群組名稱"), "  新寶庫  ");
    await user.click(screen.getByRole("button", { name: "儲存名稱" }));

    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
    expect(appFetchMock).toHaveBeenCalledWith("/api/app/groups/g1", {
      body: JSON.stringify({ name: "新寶庫" }),
      method: "PATCH",
    });
  });

  it("keeps the leave dialog open and shows recovery text on failure", async () => {
    appFetchMock.mockRejectedValueOnce(
      new AppClientError(409, "GROUP_RECONCILIATION_REQUIRED"),
    );
    const user = userEvent.setup();

    render(<LeaveGroupDialog groupId="g1" groupName="我們的生活基金" open />);

    await user.click(screen.getByRole("button", { name: "離開群組" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "請先結清款項再離開群組。",
    );
    expect(screen.getByRole("dialog", { name: "離開「我們的生活基金」" })).toBeVisible();
  });

  it("routes to /app after a successful leave", async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();

    appFetchMock.mockResolvedValueOnce(undefined);

    render(
      <LeaveGroupDialog
        groupId="g1"
        groupName="我們的生活基金"
        onSuccess={onSuccess}
        open
      />,
    );

    await user.click(screen.getByRole("button", { name: "離開群組" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("/app"));
  });

  it("keeps invite and rename at the top and leaving in the danger zone for every member", () => {
    const { rerender } = render(<GroupDetailView group={group} members={members} />);
    const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
    expect(within(header).getByRole("link", { name: "邀請成員" })).toHaveAttribute("data-emphasis", "secondary");
    expect(within(header).getByRole("button", { name: "重新命名" })).toBeVisible();
    expect(within(header).queryByRole("button", { name: "離開群組" })).not.toBeInTheDocument();
    const danger = screen.getByRole("region", { name: "危險區" });
    expect(within(danger).getByRole("button", { name: "離開群組" })).toBeVisible();
    expect(within(danger).getByRole("button", { name: "刪除空群組" })).toBeVisible();

    rerender(<GroupDetailView group={{ ...group, role: "member" }} members={members} />);
    expect(screen.queryByRole("button", { name: "重新命名" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "危險區" })).getByRole("button", { name: "離開群組" })).toBeVisible();
  });

  it("shows empty-group deletion only to owners", () => {
    const { rerender } = render(
      <GroupDetailView group={group} members={members} />,
    );

    expect(
      screen.getByRole("button", { name: "刪除空群組" }),
    ).toBeVisible();

    rerender(
      <GroupDetailView
        group={{ ...group, role: "member" }}
        members={members}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "刪除空群組" }),
    ).not.toBeInTheDocument();
  });

  it("removes an open archive dialog if the viewer is no longer an owner", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <GroupDetailView group={group} members={members} />,
    );

    await user.click(screen.getByRole("button", { name: "刪除空群組" }));
    expect(screen.getByRole("dialog")).toBeVisible();

    rerender(
      <GroupDetailView
        group={{ ...group, role: "member" }}
        members={members}
      />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(<GroupDetailView group={group} members={members} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("resets archive confirmation and errors after a normal close", async () => {
    const user = userEvent.setup();
    appFetchMock.mockRejectedValueOnce(
      new AppClientError(409, "GROUP_HAS_FINANCIAL_HISTORY"),
    );
    render(<GroupDetailView group={group} members={members} />);
    const trigger = screen.getByRole("button", { name: "刪除空群組" });

    await user.click(trigger);
    const confirmation = screen.getByLabelText(
      "輸入群組名稱以確認",
    );
    await user.type(confirmation, group.name);
    await user.click(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    );
    expect(await screen.findByRole("alert")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "關閉對話框" }));

    await waitFor(() => expect(trigger).toHaveFocus());
    await user.click(trigger);

    expect(screen.getByLabelText("輸入群組名稱以確認")).toHaveValue(
      "",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    ).toBeDisabled();
  });

  it("restores focus to the archive trigger after Escape", async () => {
    const user = userEvent.setup();
    render(<GroupDetailView group={group} members={members} />);
    const trigger = screen.getByRole("button", { name: "刪除空群組" });

    await user.click(trigger);
    await user.click(screen.getByLabelText("輸入群組名稱以確認"));
    await user.keyboard("{Escape}");

    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("requires the exact current group name before enabling deletion", async () => {
    const user = userEvent.setup();
    render(<GroupDetailView group={group} members={members} />);

    await user.click(screen.getByRole("button", { name: "刪除空群組" }));
    const confirmation = screen.getByLabelText("輸入群組名稱以確認");
    const submit = screen.getByRole("button", {
      name: "永久從清單刪除空群組",
    });

    expect(submit).toBeDisabled();
    await user.type(confirmation, "wrong");
    expect(submit).toBeDisabled();
    await user.clear(confirmation);
    await user.type(confirmation, group.name);
    expect(submit).toBeEnabled();
    await user.type(confirmation, " ");
    expect(submit).toBeDisabled();
  });
});

describe("ArchiveEmptyGroupDialog", () => {
  it("clears confirmation when the group identity changes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ArchiveEmptyGroupDialog groupId="g1" groupName={group.name} open />,
    );
    await user.type(
      screen.getByLabelText("輸入群組名稱以確認"),
      group.name,
    );
    expect(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    ).toBeEnabled();

    rerender(
      <ArchiveEmptyGroupDialog groupId="g2" groupName="Another group" open />,
    );

    expect(screen.getByLabelText("輸入群組名稱以確認")).toHaveValue(
      "",
    );
    expect(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    ).toBeDisabled();
  });

  it("archives once and navigates to the group list", async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    appFetchMock.mockResolvedValueOnce({
      data: { group_id: "g1", status: "archived" },
    });
    render(
      <ArchiveEmptyGroupDialog
        groupId="g1"
        groupName={group.name}
        onSuccess={onSuccess}
        open
      />,
    );

    await user.type(
      screen.getByLabelText("輸入群組名稱以確認"),
      group.name,
    );
    await user.click(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    );

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("/app/groups"));
    expect(appFetchMock).toHaveBeenCalledTimes(1);
    expect(appFetchMock).toHaveBeenCalledWith("/api/app/groups/g1/archive", {
      method: "POST",
    });
  });

  it.each([
    ["GROUP_HAS_OTHER_ACTIVE_MEMBERS", "其他有效成員必須先離開群組。"],
    ["GROUP_HAS_FINANCIAL_HISTORY", "已有記帳紀錄的群組無法刪除。"],
    ["OWNER_REQUIRED", "只有擁有者可以刪除空群組。"],
    ["GROUP_ACCESS_DENIED", "你已沒有此群組的存取權限。"],
  ])(
    "keeps the confirmation recoverable after %s",
    async (code, message) => {
      const user = userEvent.setup();
      const onSuccess = vi.fn();
      appFetchMock.mockRejectedValueOnce(new AppClientError(409, code));
      render(
        <ArchiveEmptyGroupDialog
          groupId="g1"
          groupName={group.name}
          onSuccess={onSuccess}
          open
        />,
      );

      const confirmation = screen.getByLabelText(
        "輸入群組名稱以確認",
      );
      await user.type(confirmation, group.name);
      await user.click(
        screen.getByRole("button", {
          name: "永久從清單刪除空群組",
        }),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(screen.getByRole("dialog")).toBeVisible();
      expect(confirmation).toHaveValue(group.name);
      expect(onSuccess).not.toHaveBeenCalled();
    },
  );

  it("locks submission and every close control while pending", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    appFetchMock.mockReturnValueOnce(new Promise(() => undefined));
    render(
      <ArchiveEmptyGroupDialog
        groupId="g1"
        groupName={group.name}
        onClose={onClose}
        open
      />,
    );

    await user.type(
      screen.getByLabelText("輸入群組名稱以確認"),
      group.name,
    );
    const submit = screen.getByRole("button", {
      name: "永久從清單刪除空群組",
    });
    const close = screen.getByRole("button", { name: "關閉對話框" });
    await user.click(submit);

    expect(
      await screen.findByRole("button", { name: "正在刪除群組…" }),
    ).toBeDisabled();
    expect(close).toBeDisabled();
    await user.click(submit);
    await user.click(close);

    expect(appFetchMock).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("ignores a pending completion after unmount", async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    let resolveRequest: ((value: unknown) => void) | undefined;
    appFetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const { unmount } = render(
      <ArchiveEmptyGroupDialog
        groupId="g1"
        groupName={group.name}
        onSuccess={onSuccess}
        open
      />,
    );
    await user.type(
      screen.getByLabelText("輸入群組名稱以確認"),
      group.name,
    );
    await user.click(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    );

    unmount();
    resolveRequest?.({ data: { group_id: "g1", status: "archived" } });
    await Promise.resolve();

    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("ignores a pending success after the group context changes", async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    let resolveRequest: ((value: unknown) => void) | undefined;
    appFetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const { rerender } = render(
      <ArchiveEmptyGroupDialog
        groupId="g1"
        groupName={group.name}
        onSuccess={onSuccess}
        open
      />,
    );
    await user.type(
      screen.getByLabelText("輸入群組名稱以確認"),
      group.name,
    );
    await user.click(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    );

    rerender(
      <ArchiveEmptyGroupDialog
        groupId="g2"
        groupName="Another group"
        onSuccess={onSuccess}
        open
      />,
    );
    resolveRequest?.({ data: { group_id: "g1", status: "archived" } });
    await Promise.resolve();

    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByLabelText("輸入群組名稱以確認")).toHaveValue(
      "",
    );
    expect(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    ).toBeDisabled();
  });

  it("ignores a pending failure after the group context changes", async () => {
    const user = userEvent.setup();
    let rejectRequest: ((reason?: unknown) => void) | undefined;
    appFetchMock.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectRequest = reject;
      }),
    );
    const { rerender } = render(
      <ArchiveEmptyGroupDialog groupId="g1" groupName={group.name} open />,
    );
    await user.type(
      screen.getByLabelText("輸入群組名稱以確認"),
      group.name,
    );
    await user.click(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    );

    rerender(
      <ArchiveEmptyGroupDialog groupId="g2" groupName="Another group" open />,
    );
    rejectRequest?.(new AppClientError(403, "GROUP_ACCESS_DENIED"));
    await Promise.resolve();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("輸入群組名稱以確認")).toHaveValue(
      "",
    );
    expect(
      screen.getByRole("button", {
        name: "永久從清單刪除空群組",
      }),
    ).toBeDisabled();
  });
});
