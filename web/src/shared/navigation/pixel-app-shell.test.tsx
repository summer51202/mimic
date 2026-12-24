import { cleanup, screen, within } from "@testing-library/react";
import { render } from "@/test/render-with-intl";
import { afterEach, expect, it, vi } from "vitest";
import { usePathname } from "next/navigation";
import { PixelAppShell } from "./pixel-app-shell";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(), useSearchParams: () => new URLSearchParams() }));
afterEach(cleanup);

it.each([
  ["/app", false],
  ["/app/analysis", false],
  ["/app/tasks", true],
  ["/app/spaces/00000000-0000-4000-8000-000000000001", true],
] as const)("renders the shell quick action on %s only when eligible", (pathname, visible) => {
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<PixelAppShell>Content</PixelAppShell>);
  expect(Boolean(screen.queryByRole("link", { name: "記一筆支出" }))).toBe(visible);
});

it("links the logo to the app home with a matching label", () => {
  vi.mocked(usePathname).mockReturnValue("/app/tasks");
  render(<PixelAppShell>Content</PixelAppShell>);
  const logo = screen.getByRole("link", { name: "回到首頁" });
  expect(logo).toHaveAttribute("href", "/app");
  expect(screen.queryByRole("link", { name: "回到 mimic 入口頁" })).not.toBeInTheDocument();
});

it.each([["/app/tasks", null], ["/app/settings/profile", "page"]])("keeps settings in the top bar on %s", (pathname, current) => {
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<PixelAppShell>Content</PixelAppShell>);
  const settings = within(screen.getByRole("banner")).getByRole("link", { name: "設定" });
  expect(settings).toHaveAttribute("href", "/app/settings");
  expect(settings.getAttribute("aria-current")).toBe(current);
  expect(screen.getAllByRole("link", { name: "設定" })).toHaveLength(1);
});

it("loads the navigation icons eagerly but keeps the quick action icon lazy", () => {
  vi.mocked(usePathname).mockReturnValue("/app/tasks");
  const { container } = render(<PixelAppShell>Content</PixelAppShell>);
  const navIcons = container.querySelectorAll("nav[data-app-navigation] img");
  expect(navIcons.length).toBeGreaterThan(0);
  for (const icon of navIcons) expect(icon).toHaveAttribute("loading", "eager");
  expect(container.querySelector('a[href^="/app?quick"] img, a[href*="quick=1"] img')).toHaveAttribute("loading", "lazy");
});

it("reserves the floating button's measured height, shadow and gap under the content", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/shared/navigation/pixel-app-shell.module.css", "utf8");
  expect(css).toMatch(/--mimic-quick-action-clearance: calc\(\s*max\(var\(--mimic-quick-action-height\), var\(--mimic-quick-action-measured, 0px\)\) \+ var\(--mimic-quick-action-shadow\)\s*\+ var\(--mimic-quick-action-bottom\) \+ var\(--mimic-quick-action-gap\)\s*\)/);
  expect(css).toMatch(/\.main\[data-quick-action\] \{[^}]*padding-bottom: var\(--mimic-quick-action-clearance\)/);

  const observed: Element[] = [];
  vi.stubGlobal("ResizeObserver", class { constructor(private readonly callback: () => void) {} observe(target: Element) { observed.push(target); } disconnect() {} });
  const height = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ height: 61.5 } as DOMRect);
  vi.mocked(usePathname).mockReturnValue("/app/tasks");
  const { container } = render(<PixelAppShell>Content</PixelAppShell>);
  const shell = container.firstElementChild as HTMLElement;
  expect(shell.style.getPropertyValue("--mimic-quick-action-measured")).toBe("61.5px");
  expect(observed[0]).toHaveTextContent("記一筆支出");
  height.mockRestore();
  vi.unstubAllGlobals();
});
