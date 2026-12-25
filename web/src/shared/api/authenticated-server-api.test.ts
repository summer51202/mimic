import { beforeEach, describe, expect, it, vi } from "vitest";

import { testToken } from "@/test/tokens";

import { ApiError, ApiUnavailableError } from "./errors";
import { requestToApi } from "./server-api";
import { authenticatedServerApi } from "./authenticated-server-api";
import { cookies, headers } from "next/headers";

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(),
  headers: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => { throw new Error(`to ${path}`); }),
}));

vi.mock("./server-api", () => ({
  postToApi: vi.fn(),
  requestToApi: vi.fn(),
}));

const cookiesMock = vi.mocked(cookies);
const headersMock = vi.mocked(headers);
const requestToApiMock = vi.mocked(requestToApi);

describe("authenticated server API boundary", () => {
  beforeEach(() => {
    cookiesMock.mockReset();
    headersMock.mockReset();
    requestToApiMock.mockReset();
  });

  it("reads the access cookie and request id for server component API reads", async () => {
    cookiesMock.mockResolvedValueOnce({
      get: (name: string) =>
        name === "mimic_access" ? { name, value: "server-access" } : undefined,
    } as Awaited<ReturnType<typeof cookies>>);
    headersMock.mockResolvedValueOnce(new Headers({ "x-request-id": "req_srv" }));
    requestToApiMock.mockResolvedValueOnce([{ id: "group_1" }]);

    const data = await authenticatedServerApi("/groups", { method: "GET" });

    expect(data).toEqual([{ id: "group_1" }]);
    expect(requestToApiMock).toHaveBeenCalledWith("/groups", {
      accessToken: "server-access",
      method: "GET",
      requestId: "req_srv",
    });
  });

  it("does not refresh when the server access cookie is missing", async () => {
    cookiesMock.mockResolvedValueOnce({
      get: () => undefined,
    } as Awaited<ReturnType<typeof cookies>>);
    headersMock.mockResolvedValueOnce(new Headers());

    await expect(
      authenticatedServerApi("/groups", { method: "GET" }),
    ).rejects.toMatchObject({
      code: "SESSION_REQUIRED",
      status: 401,
    } satisfies Partial<ApiError>);

    expect(requestToApiMock).not.toHaveBeenCalled();
  });

  const read = (cookieValues: Record<string, string>, pagePath?: string) => {
    cookiesMock.mockResolvedValueOnce({
      get: (name: string) => cookieValues[name] ? { name, value: cookieValues[name] } : undefined,
    } as Awaited<ReturnType<typeof cookies>>);
    headersMock.mockResolvedValueOnce(new Headers(pagePath ? { "x-mimic-page-path": pagePath } : {}));

    return authenticatedServerApi("/groups", { method: "GET" });
  };

  it("sends a refused token to be renewed and back to the page", async () => {
    requestToApiMock.mockRejectedValue(new ApiError(401, "UNAUTHORIZED"));
    const token = testToken(900, 60);

    await expect(read({ mimic_access: token }, "/app/analysis?period=week")).rejects.toThrow("to /api/auth/refresh?returnTo=%2Fapp%2Fanalysis%3Fperiod%3Dweek");
    // Without an address, or with a token that is new already, there is nothing to gain.
    await expect(read({ mimic_access: token })).rejects.toMatchObject({ status: 401 });
    await expect(read({ mimic_access: testToken(900) }, "/app")).rejects.toMatchObject({ status: 401 });
  });

  it("is unavailable when only the refresh token is left", async () => {
    await expect(read({ mimic_refresh: "refresh" }, "/app")).rejects.toBeInstanceOf(ApiUnavailableError);
  });
});
