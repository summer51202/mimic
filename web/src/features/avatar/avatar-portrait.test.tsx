import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { AvatarPortrait } from "./avatar-portrait";

afterEach(cleanup);

it.each([48, 96] as const)("draws the hooded traveller placeholder at %i px before a class is chosen", (size) => {
  const { container } = render(<AvatarPortrait avatarClass={null} size={size} />);
  const slot = container.querySelector('[data-avatar-slot="empty"]')!;
  expect(slot.tagName).toBe("IMG");
  expect(slot).toHaveAttribute("src", "/pixel-ui/v1/avatars/placeholder-portrait.png");
  expect(slot).toHaveAttribute("width", String(size));
  expect(slot).toHaveAttribute("height", String(size));
  // Decorative: callers keep their own no-class text (avatar.rosterAltNone and the settings label).
  expect(slot).toHaveAttribute("aria-hidden", "true");
  expect(slot).toHaveAttribute("alt", "");
});

it("keeps the class portrait once a class is chosen", () => {
  const { container } = render(<AvatarPortrait avatarClass="mage" size={48} alt="小明（法師）" />);
  const portrait = container.querySelector("img")!;
  expect(portrait).toHaveAttribute("src", "/pixel-ui/v1/avatars/mage-portrait.png");
  expect(portrait).toHaveAttribute("data-avatar-slot", "mage");
  expect(portrait).not.toHaveAttribute("aria-hidden");
});
