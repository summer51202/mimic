"use client";

import { goToLogin } from "@/shared/auth/go-to-login";

interface AppErrorBody {
  error?: { code?: string; field?: string; rows?: unknown };
}

/** Sent on `window` when a write in a space has succeeded. */
export const RECORDS_CHANGED = "mimic:records-changed";

/** Fix round 4: rows a batch write rejected; `index` is the position in the sent array. */
export interface AppRowError {
  index: number;
  code: string;
}

export class AppClientError extends Error {
  readonly code: string;
  readonly field?: string;
  readonly status: number;
  readonly rows?: AppRowError[];

  constructor(status: number, code: string, field?: string, rows?: AppRowError[]) {
    super(code);
    this.status = status;
    this.code = code;
    this.field = field;
    this.rows = rows;
  }
}

function readRows(value: unknown): AppRowError[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const rows = value.filter((row): row is AppRowError => typeof row === "object" && row !== null
    && Number.isSafeInteger((row as AppRowError).index) && typeof (row as AppRowError).code === "string");
  return rows.length ? rows : undefined;
}

export async function appFetch<T>(
  path: string,
  options: Omit<RequestInit, "headers"> & { headers?: Record<string, string> },
): Promise<T> {
  let csrfToken = await readCsrfToken();
  const sentAfter = refreshes;
  let response = await sendRequest(path, options, csrfToken);

  // The proxy renews an old session before the request arrives; this is for a token the API refuses all the same.
  if (response.status === 401) {
    // Renewed by another request while this one was on its way: only send it again.
    if (sentAfter === refreshes) {
      await refreshOnce(csrfToken);
    }

    csrfToken = await readCsrfToken();
    response = await sendRequest(path, options, csrfToken);
  }

  if (!response.ok) {
    throw await responseError(response);
  }

  if ((options.method ?? "GET") !== "GET" && path.startsWith("/api/app/spaces/")) {
    window.dispatchEvent(new Event(RECORDS_CHANGED));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

let refreshes = 0;
let refreshing: Promise<void> | null = null;

/** Requests that are refused at the same time wait for one refresh. */
function refreshOnce(csrfToken: string): Promise<void> {
  refreshing ??= refresh(csrfToken).finally(() => {
    refreshing = null;
  });

  return refreshing;
}

async function refresh(csrfToken: string): Promise<void> {
  const response = await fetch("/api/auth/refresh", {
    headers: {
      "content-type": "application/json",
      "x-csrf-token": csrfToken,
    },
    method: "POST",
  });

  if (!response.ok) {
    if (response.status === 401) {
      goToLogin();
    }

    throw await responseError(response);
  }

  refreshes += 1;
}

async function readCsrfToken(): Promise<string> {
  const csrf = await fetch("/api/auth/csrf").then((response) =>
    response.json() as Promise<{ token: string }>,
  );

  return csrf.token;
}

function sendRequest(
  path: string,
  options: Omit<RequestInit, "headers"> & { headers?: Record<string, string> },
  csrfToken: string,
): Promise<Response> {
  return fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...options.headers,
      "x-csrf-token": csrfToken,
    },
  });
}

async function responseError(response: Response): Promise<AppClientError> {
  const body = (await response.json().catch(() => ({}))) as AppErrorBody;

  return new AppClientError(
    response.status,
    body.error?.code ?? `HTTP_${response.status}`,
    body.error?.field,
    readRows(body.error?.rows),
  );
}
