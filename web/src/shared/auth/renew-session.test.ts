import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, ApiUnavailableError } from "@/shared/api/errors";
import { postToApi } from "@/shared/api/server-api";
import { testToken } from "@/test/tokens";

import { isSessionOver, renewSession } from "./renew-session";

vi.mock("server-only", () => ({}));
vi.mock("@/shared/api/server-api", () => ({ postToApi: vi.fn() }));

const post = vi.mocked(postToApi);
const payload = (life = 900) => ({ access_token: testToken(life), refresh_token: "next", user: null });

describe("renewSession", () => {
  beforeEach(() => post.mockReset());

  it("asks the API once for three requests at the same time, and for one that comes a little later", async () => {
    let answer!: (value: unknown) => void;
    post.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    const three = [renewSession("r-three"), renewSession("r-three"), renewSession("r-three")];
    const tokens = payload();
    answer(tokens);

    await expect(Promise.all(three)).resolves.toEqual([tokens, tokens, tokens]);
    await expect(renewSession("r-three")).resolves.toBe(tokens);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/auth/refresh", { refresh_token: "r-three" });
  });

  it("keeps sessions apart, and asks again when the kept token has run out", async () => {
    post.mockResolvedValueOnce(payload(0)).mockResolvedValueOnce(payload()).mockResolvedValueOnce(payload());
    await Promise.all([renewSession("r-a"), renewSession("r-b")]);
    await renewSession("r-a");
    expect(post.mock.calls.map(([, body]) => (body as { refresh_token: string }).refresh_token)).toEqual(["r-a", "r-b", "r-a"]);
  });

  it("gives everybody the same error and does not keep it", async () => {
    post.mockRejectedValueOnce(new ApiUnavailableError()).mockResolvedValueOnce(payload());
    const both = await Promise.allSettled([renewSession("r-error"), renewSession("r-error")]);
    expect(both.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
    await expect(renewSession("r-error")).resolves.toMatchObject({ refresh_token: "next" });
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("tells an ended session from an API that does not answer", () => {
    expect([new ApiError(401, "INVALID_REFRESH_TOKEN"), new ApiUnavailableError(), new Error("x")].map(isSessionOver)).toEqual([true, false, false]);
  });
});
