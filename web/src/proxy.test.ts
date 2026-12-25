import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, ApiUnavailableError } from "@/shared/api/errors";
import { postToApi } from "@/shared/api/server-api";
import { testToken } from "@/test/tokens";

import { proxy } from "./proxy";

vi.mock("server-only", () => ({}));
vi.mock("@/shared/api/server-api", () => ({ postToApi: vi.fn() }));

const post = vi.mocked(postToApi);
let session = 0;
/** A refresh token of its own for every test: answers are shared per token. */
const refreshToken = () => `refresh-${session}`;
const ask = (path: string, cookies: Record<string, string>) => proxy(new NextRequest(`http://localhost${path}`, {
  headers: { cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ") },
}));
/** What the page or route behind the proxy reads. */
const seen = (response: Response, header: string) => response.headers.get(`x-middleware-request-${header}`);
const setCookies = (response: Response) => response.headers.getSetCookie();

describe("the session proxy", () => {
  beforeEach(() => {
    post.mockReset();
    session += 1;
  });

  it("lets a request with a good token through and tells the page its address", async () => {
    const access = testToken(900);
    const response = await ask("/app/analysis?period=week", { mimic_access: access, mimic_refresh: refreshToken() });

    expect(post).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBeNull();
    expect(seen(response, "x-mimic-page-path")).toBe("/app/analysis?period=week");
    expect(seen(response, "cookie")).toContain(access);
    expect(setCookies(response)).toEqual([]);
  });

  it.each([
    ["an old token", "/app/analysis", { mimic_access: testToken(900, 901) }],
    ["no access cookie", "/app/analysis", {}],
    ["an old token on a data route", "/api/app/home", { mimic_access: testToken(900, 901) }],
  ])("renews %s for the request itself and for the browser", async (_name, path, cookies) => {
    const access = testToken(900, 0, `new-${session}`);
    post.mockResolvedValueOnce({ access_token: access, refresh_token: "rotated", user: null });
    const response = await ask(path, { ...cookies, mimic_refresh: refreshToken(), mimic_csrf: "csrf" });

    expect(response.headers.get("location")).toBeNull();
    expect(seen(response, "cookie")).toContain(`mimic_access=${access}`);
    expect(seen(response, "cookie")).toContain("mimic_refresh=rotated");
    expect(seen(response, "cookie")).toContain("mimic_csrf=csrf");
    expect(setCookies(response).map((value) => value.split(";")[0])).toEqual([`mimic_access=${access}`, "mimic_refresh=rotated"]);
    expect(setCookies(response).every((value) => /HttpOnly/i.test(value))).toBe(true);
  });

  it("renews once for three requests at the same time", async () => {
    post.mockResolvedValueOnce({ access_token: testToken(900), refresh_token: "rotated", user: null });
    const cookies = { mimic_access: testToken(900, 901), mimic_refresh: refreshToken() };
    const responses = await Promise.all(["/app/analysis", "/api/app/home", "/api/app/tasks"].map((path) => ask(path, cookies)));

    expect(post).toHaveBeenCalledTimes(1);
    expect(responses.map((response) => setCookies(response).length)).toEqual([2, 2, 2]);
  });

  it("sends a page to the login page with its address when the session is over", async () => {
    post.mockRejectedValueOnce(new ApiError(401, "INVALID_REFRESH_TOKEN"));
    const response = await ask("/app/personal?space=1&quick=1", { mimic_refresh: refreshToken() });

    expect(response.headers.get("location")).toBe("http://localhost/login?returnTo=%2Fapp%2Fpersonal%3Fspace%3D1%26quick%3D1");
    expect(setCookies(response).map((value) => value.split(";")[0])).toEqual(["mimic_access=", "mimic_refresh="]);
    expect((await ask("/app", {})).headers.get("location")).toBe("http://localhost/login?returnTo=%2Fapp");
  });

  it("lets a data route answer for itself when the session is over", async () => {
    post.mockRejectedValueOnce(new ApiError(401, "INVALID_REFRESH_TOKEN"));
    const response = await ask("/api/app/home", { mimic_access: testToken(900, 901), mimic_refresh: refreshToken(), mimic_csrf: "csrf" });

    expect(response.headers.get("location")).toBeNull();
    expect(seen(response, "cookie")).toBe("mimic_csrf=csrf");
    expect(setCookies(response)).toHaveLength(2);
  });

  it("keeps the session when the API does not answer", async () => {
    post.mockRejectedValueOnce(new ApiUnavailableError());
    const response = await ask("/app/analysis", { mimic_access: testToken(900, 901), mimic_refresh: refreshToken() });

    expect(response.headers.get("location")).toBeNull();
    expect(seen(response, "cookie")).toBe(`mimic_refresh=${refreshToken()}`);
    expect(setCookies(response)).toEqual([]);
  });
});
