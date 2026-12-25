import { describe, expect, it } from "vitest";

import { currentAppSection, quickExpenseHref, showsBuddy } from "./app-section";

describe("currentAppSection", () => {
  it("selects groups for shared and pooled space pages", () => {
    expect(currentAppSection("/app/spaces/00000000-0000-4000-8000-000000000001")).toBe("/app/groups");
  });
  it.each([
    ["/app", "/app"],
    ["/app/personal", "/app/personal"],
    ["/app/groups", "/app/groups"],
    ["/app/groups/g1", "/app/groups"],
    ["/app/analysis", "/app/analysis"],
    ["/app/tasks", "/app/tasks"],
    ["/app/settings", "/app/settings"],
    ["/app/settings/profile", "/app/settings"],
  ])("maps %s to %s", (pathname, expectedSection) => {
    expect(currentAppSection(pathname)).toBe(expectedSection);
  });
});

describe("showsBuddy", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  it.each([
    ["/app", false],
    ["/app/settings", false],
    ["/app/groups/new", false],
    ["/app/groups/join", false],
    [`/app/groups/${id}/invite`, false],
    ["/app/personal", true],
    ["/app/personal/import", true],
    ["/app/analysis", true],
    ["/app/groups", true],
    [`/app/groups/${id}`, true],
    [`/app/spaces/${id}`, true],
    ["/app/tasks", true],
    ["/app/adventure-log", true],
  ])("%s: %s", (pathname, visible) => expect(showsBuddy(pathname)).toBe(visible));
});

describe('quickExpenseHref', () => {
  it('keeps the current space or personal ledger instead of changing accounting mode', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(quickExpenseHref(`/app/spaces/${id}`, '')).toBe(`/app/spaces/${id}?quick=1`);
    expect(quickExpenseHref('/app/personal', `space=${id}`)).toBe(`/app/personal?space=${id}&quick=1`);
    expect(quickExpenseHref('/app', `group=${id}`)).toBe(`/app?group=${id}&quick=1`);
    expect(quickExpenseHref(`/app/groups/${id}`, '')).toBe(`/app?group=${id}&quick=1`);
    expect(quickExpenseHref('/app/tasks', '')).toBe('/app?quick=1');
  });
});
