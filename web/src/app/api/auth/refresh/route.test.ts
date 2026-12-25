import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ApiConfigurationError,
  ApiError,
  ApiUnavailableError,
} from "@/shared/api/errors";
import { ApiContractError } from "@/shared/api/read-envelope";
import { postToApi } from "@/shared/api/server-api";
import { authCookies } from "@/shared/auth/cookies";

import { GET, POST } from "./route";

vi.mock("server-only", () => ({}));

vi.mock("@/shared/api/server-api", () => ({
  postToApi: vi.fn(),
}));

const postToApiMock = vi.mocked(postToApi);

// Answers are kept for a moment per refresh token, and every test here uses the same one.
beforeEach(() => (globalThis as { __mimicRenewals?: Map<string, unknown> }).__mimicRenewals?.clear());

describe("GET /api/auth/refresh", () => {
  beforeEach(() => {
    postToApiMock.mockReset();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("MIMIC_COOKIE_SECURE", "");
  });

  it.each([
    ["/app", "http://localhost/app"],
    ["/app/settings", "http://localhost/app/settings"],
    ["/invite/abcDEF123_-4", "http://localhost/invite/abcDEF123_-4"],
  ])("redirects to accepted returnTo value %s", async (returnTo, location) => {
    postToApiMock.mockResolvedValueOnce(authPayload());

    const response = await GET(refreshRequest(returnTo));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(location);
  });

  it.each([
    "/api/auth/refresh",
    "/login",
    "/register",
    "https://evil.example/app",
    "//evil.example/app",
    "/app\\settings",
    "/app/../api/auth/refresh?returnTo=%2Fapp%2F..%2Fapi%2Fauth%2Frefresh",
  ])("falls back to /app for unsafe returnTo value %s", async (returnTo) => {
    postToApiMock.mockResolvedValueOnce(authPayload());

    const response = await GET(refreshRequest(returnTo));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/app");
  });
});

describe("GET /api/auth/refresh without a new session", () => {
  beforeEach(() => postToApiMock.mockReset());

  it("goes to the login page with the address, and forgets the session only when it is over", async () => {
    postToApiMock.mockRejectedValueOnce(new ApiError(401, "INVALID_REFRESH_TOKEN"));
    const over = await GET(refreshRequest("/app/analysis?period=week"));
    expect(over.headers.get("location")).toBe("http://localhost/login?returnTo=%2Fapp%2Fanalysis%3Fperiod%3Dweek");
    expect(over.headers.getSetCookie()).toHaveLength(3);

    postToApiMock.mockRejectedValueOnce(new ApiUnavailableError());
    const down = await GET(refreshRequest("/app/analysis"));
    expect(down.headers.get("location")).toBe("http://localhost/login?returnTo=%2Fapp%2Fanalysis");
    expect(down.headers.getSetCookie()).toEqual([]);
  });
});

describe("POST /api/auth/refresh", () => {
  beforeEach(() => {
    postToApiMock.mockReset();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("MIMIC_COOKIE_SECURE", "");
  });

  it("rotates the session cookies and returns a token-free success response", async () => {
    postToApiMock.mockResolvedValueOnce(authPayload());

    const response = await POST(programmaticRefreshRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(postToApiMock).toHaveBeenCalledWith("/auth/refresh", {
      refresh_token: "refresh-secret",
    });

    const setCookies = response.headers.getSetCookie();
    expect(setCookies).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${authCookies.access}=${jwtLikeToken()}`),
        expect.stringContaining(
          `${authCookies.refresh}=rotated-refresh-secret`,
        ),
      ]),
    );
    // Other requests may have just read the CSRF token.
    expect(setCookies).toHaveLength(2);
  });

  it("rejects programmatic refresh with invalid CSRF", async () => {
    const response = await POST(
      programmaticRefreshRequest({ csrfHeader: "different" }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "CSRF_INVALID" });
    expect(postToApiMock).not.toHaveBeenCalled();
  });

  it("rejects programmatic refresh without a refresh cookie", async () => {
    const response = await POST(
      new Request("http://localhost/api/auth/refresh", {
        headers: {
          cookie: `${authCookies.csrf}=csrf-token`,
          "x-csrf-token": "csrf-token",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { code: "SESSION_REQUIRED" },
    });
    expect(postToApiMock).not.toHaveBeenCalled();
    expect(response.headers.getSetCookie()).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${authCookies.access}=;`),
        expect.stringContaining(`${authCookies.refresh}=;`),
        expect.stringContaining(`${authCookies.csrf}=;`),
      ]),
    );
  });

  it("clears the session when the backend rejects the refresh token", async () => {
    postToApiMock.mockRejectedValueOnce(
      new ApiError(401, "INVALID_REFRESH_TOKEN"),
    );

    const response = await POST(programmaticRefreshRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { code: "SESSION_REQUIRED" },
    });
    expect(response.headers.getSetCookie()).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${authCookies.access}=;`),
        expect.stringContaining(`${authCookies.refresh}=;`),
        expect.stringContaining(`${authCookies.csrf}=;`),
      ]),
    );
  });

  it.each([
    [new ApiUnavailableError(), 503, "UPSTREAM_UNAVAILABLE"],
    [new ApiConfigurationError(), 500, "API_CONFIGURATION_ERROR"],
    [new ApiContractError("invalid auth payload"), 502, "API_CONTRACT_ERROR"],
  ])(
    "preserves the session for operational refresh failures",
    async (error, expectedStatus, expectedCode) => {
      postToApiMock.mockRejectedValueOnce(error);

      const response = await POST(programmaticRefreshRequest());

      expect(response.status).toBe(expectedStatus);
      await expect(response.json()).resolves.toEqual({
        error: { code: expectedCode },
      });
      expect(response.headers.getSetCookie()).toEqual([]);
    },
  );
});

function refreshRequest(returnTo: string): Request {
  return new Request(
    `http://localhost/api/auth/refresh?returnTo=${encodeURIComponent(returnTo)}`,
    {
      headers: {
        cookie: `${authCookies.refresh}=refresh-secret`,
      },
    },
  );
}

function programmaticRefreshRequest(
  options: {
    csrfCookie?: string;
    csrfHeader?: string;
    refreshToken?: string;
  } = {},
): Request {
  const csrfCookie = options.csrfCookie ?? "csrf-token";
  const csrfHeader = options.csrfHeader ?? "csrf-token";
  const refreshToken = options.refreshToken ?? "refresh-secret";

  return new Request("http://localhost/api/auth/refresh", {
    headers: {
      cookie: `${authCookies.refresh}=${refreshToken}; ${authCookies.csrf}=${csrfCookie}`,
      "x-csrf-token": csrfHeader,
    },
    method: "POST",
  });
}

function authPayload() {
  return {
    access_token: jwtLikeToken(),
    refresh_token: "rotated-refresh-secret",
    user: {
      id: "user_1",
    },
  };
}

function jwtLikeToken(): string {
  return ["header", "payload", "signature"]
    .map((part) => Buffer.from(part).toString("base64url"))
    .join(".");
}
