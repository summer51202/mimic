import { expect, it, vi } from "vitest";

import { GET } from "./route";

vi.mock("server-only", () => ({}));

const ask = async (cookie?: string) => {
  const response = GET(new Request("http://localhost/api/auth/csrf", { headers: cookie ? { cookie } : {} }));
  const { token } = await response.json() as { token: string };
  expect(response.headers.getSetCookie()[0]).toContain(`mimic_csrf=${token};`);
  return token;
};

it("keeps the token that is in use, and makes a new one without a usable one", async () => {
  const first = await ask();
  expect(first).toMatch(/^[\w-]{43}$/);
  await expect(ask(`mimic_csrf=${first}`)).resolves.toBe(first);
  for (const bad of ["mimic_csrf=", "mimic_csrf=short", "other=1"]) expect(await ask(bad)).not.toBe(first);
});
