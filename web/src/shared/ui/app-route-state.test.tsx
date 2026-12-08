import { readFileSync } from "node:fs";
import path from "node:path";

import { cleanup, screen } from "@testing-library/react";
import { render } from "@/test/render-with-intl";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppRouteState } from "./app-route-state";

afterEach(cleanup);

describe("AppRouteState", () => {
  it("renders unavailable recovery copy in an alert", () => {
    render(<AppRouteState variant="unavailable" />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "咪咪庫暫時連不上寶箱，資料已妥善保管，請稍後再試。",
    );
  });

  it("calls Retry exactly once", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<AppRouteState onRetry={onRetry} variant="unknown" />);

    await user.click(screen.getByRole("button", { name: "重試" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("links back to the overview", () => {
    render(<AppRouteState returnHref="/app" variant="forbidden" />);

    expect(screen.getByRole("link", { name: "返回總覽" })).toHaveAttribute(
      "href",
      "/app",
    );
  });

  it("uses status semantics while loading", () => {
    render(<AppRouteState variant="loading" />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "咪咪庫正在開啟寶箱…",
    );
  });

  it("shows the recovery-log kicker on failures only, not while loading", () => {
    render(<AppRouteState variant="loading" />);
    expect(screen.queryByText("mimic 復原紀錄")).not.toBeInTheDocument();
    cleanup();

    render(<AppRouteState variant="unknown" />);
    expect(screen.getByText("mimic 復原紀錄")).toBeInTheDocument();
  });

  it("does not disclose private identifiers in not-found copy", () => {
    const privateGroupId = "group-private-123";
    const privateFundId = "fund-private-456";
    render(<AppRouteState returnHref="/app/groups" variant="not-found" />);

    const state = screen.getByRole("alert");
    expect(state).toHaveTextContent("找不到這個寶箱。");
    expect(state).not.toHaveTextContent(privateGroupId);
    expect(state).not.toHaveTextContent(privateFundId);
  });

  it("draws the native serious Mimiku at desktop × 1", () => {
    render(<AppRouteState variant="not-found" />);

    const mimiku = screen.getByRole("img", { name: "咪咪庫正在守衛" });
    expect(mimiku).toHaveAttribute("src", "/pixel-ui/v1/mimiku/state-serious-desktop.png");
    expect([mimiku.getAttribute("width"), mimiku.getAttribute("height")]).toEqual(["118", "123"]);
  });

  it("keeps the 42rem frame regardless of CSS chunk order", () => {
    // PixelFrame's `.frame { max-width: 100% }` has the same specificity as a bare `.frame` here.
    const css = readFileSync(path.join(process.cwd(), "src/shared/ui/app-route-state.module.css"), "utf8");
    expect(css).toMatch(/\.page > \.frame\s*\{[^}]*max-width:\s*42rem/);
    expect(css).not.toMatch(/^\s*\.frame\s*\{/m);
  });
});
