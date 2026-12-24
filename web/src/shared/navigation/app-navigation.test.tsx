import { cleanup, screen } from "@testing-library/react";
import { render } from "@/test/render-with-intl";
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { AppNavigation } from "./app-navigation";
import { currentAppSection } from "./app-section";

afterEach(() => {
  cleanup();
});

describe("AppNavigation", () => {
  it("keeps mobile labels on one readable line", () => {
    const css = readFileSync(
      path.join(
        process.cwd(),
        "src",
        "shared",
        "navigation",
        "app-navigation.module.css",
      ),
      "utf8",
    );

    expect(css).toMatch(
      /\.navigation\[data-variant="mobile"\]\s+\.label\s*\{[^}]*white-space:\s*nowrap/,
    );
  });

  it("renders bottom navigation semantics for phone layout", () => {
    render(<AppNavigation currentSection="/app" variant="mobile" />);

    const navigation = screen.getByRole("navigation", {
      name: "主要導覽",
    });

    expect(navigation).toHaveAttribute("data-variant", "mobile");
    // The shared nav.header.label string, not hard-coded English.
    expect(navigation).toHaveAttribute("aria-label", "主要導覽");
    expect(navigation).toHaveAttribute("data-app-navigation");
    expect(screen.getByRole("link", { name: /首頁/ })).toHaveAttribute(
      "href",
      "/app",
    );
  });

  it("renders side rail landmark semantics for desktop layout", () => {
    render(<AppNavigation currentSection="/app" variant="desktop" />);

    const navigation = screen.getByRole("navigation", {
      name: "主要導覽",
    });

    expect(navigation).toHaveAttribute("data-variant", "desktop");
    expect(screen.queryByText("mimic")).not.toBeInTheDocument();
  });

  it("indicates the current route while linking to primary sections", () => {
    render(<AppNavigation currentSection="/app" variant="desktop" />);

    const overview = screen.getByRole("link", { name: /首頁/ });
    const groups = screen.getByRole("link", { name: /共同群組/ });
    const tasks = screen.getByRole("link", { name: /任務/ });
    const analysis = screen.getByRole("link", { name: "分析" });

    expect(overview).toHaveAttribute("aria-current", "page");
    expect(groups).toHaveAttribute("href", "/app/groups");
    expect(tasks).toHaveAttribute("href", "/app/tasks");
    expect(analysis).toHaveAttribute("href", "/app/analysis");
    expect(screen.queryByRole("link", { name: /設定|Funds|Activity/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/app", "/app/personal", "/app/groups", "/app/analysis", "/app/tasks",
    ]);
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it.each([
    ["/app/groups/g1", "共同群組"],
    ["/app/personal", "我的寶箱"],
    ["/app/tasks", "任務"],
    ["/app/analysis", "分析"],
  ])("indicates %s as the %s section", (currentPath, currentLabel) => {
    render(
      <AppNavigation
        currentSection={currentAppSection(currentPath)}
        variant="desktop"
      />,
    );

    expect(screen.getByRole("link", { name: currentLabel })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "首頁" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("does not expose inaccessible icon-only controls", () => {
    render(<AppNavigation currentSection="/app" variant="mobile" />);

    for (const item of screen.getAllByRole("link")) {
      expect(item).toHaveAccessibleName();
    }

    for (const item of screen.queryAllByRole("button")) {
      expect(item).toHaveAccessibleName();
    }
  });

  it("exposes tasks instead of legacy Fund activity", () => {
    render(<AppNavigation currentSection="/app" variant="desktop" />);

    expect(
      screen.getByRole("link", { name: "任務" }),
    ).toHaveAttribute("href", "/app/tasks");
  });
});
