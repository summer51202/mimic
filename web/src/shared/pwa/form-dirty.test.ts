import { afterEach, expect, it, vi } from "vitest";

import { trackFormDirty } from "./form-dirty";

afterEach(() => { document.body.innerHTML = ""; vi.useRealTimers(); });

it("reports an edit only after the event, so the field's own handler reads the new value first", () => {
  vi.useFakeTimers();
  document.body.innerHTML = "<form><textarea></textarea></form>";
  const box = document.querySelector("textarea")!;
  const order: string[] = [];
  const tracker = trackFormDirty(document, () => order.push(`settled ${tracker.isDirty()}`));
  box.addEventListener("input", () => order.push("field"));
  box.focus();
  box.value = "a";
  box.dispatchEvent(new Event("input", { bubbles: true }));
  expect(tracker.isDirty()).toBe(true);
  expect(order).toEqual(["field"]);
  vi.runAllTimers();
  expect(order).toEqual(["field", "settled true"]);
  tracker.dispose();
});
