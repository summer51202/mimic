export type ApiErrorCode = string;

/** Fix round 4: a batch write that failed names its rows (`index` is the position in the sent array). */
export interface ApiRowError {
  index: number;
  code: ApiErrorCode;
}

export class ApiError extends Error {
  readonly name: string = "ApiError";
  readonly status: number;
  readonly code: ApiErrorCode;
  rows?: ApiRowError[];

  constructor(status: number, code: ApiErrorCode, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

const ROW_ERROR_LIMIT = 2000;

/** Reads `rows: [{ index, code }]` from an error body; anything malformed is dropped, never thrown. */
export function readRowErrors(value: unknown): ApiRowError[] | undefined {
  if (!isRecord(value) || !Array.isArray(value.rows) || value.rows.length === 0 || value.rows.length > ROW_ERROR_LIMIT) {
    return undefined;
  }

  const rows: ApiRowError[] = [];

  for (const row of value.rows) {
    if (!isRecord(row) || !Number.isSafeInteger(row.index) || (row.index as number) < 0
      || typeof row.code !== "string" || row.code.trim().length === 0) {
      return undefined;
    }

    rows.push({ index: row.index as number, code: sanitizeErrorCode(row.code) });
  }

  return rows;
}

export class ApiConfigurationError extends Error {
  readonly name = "ApiConfigurationError";
}

export class ApiUnavailableError extends ApiError {
  readonly name = "ApiUnavailableError";

  constructor() {
    super(503, "UPSTREAM_UNAVAILABLE", "The API is unavailable.");
  }
}

export function mapApiError(status: number, codeOrMessage?: unknown): ApiError {
  const code = readSafeErrorCode(status, codeOrMessage);

  return new ApiError(status, code, messageForStatus(status, code));
}

function readSafeErrorCode(status: number, value: unknown): ApiErrorCode {
  if (typeof value === "string" && value.trim().length > 0) {
    return sanitizeErrorCode(value);
  }

  if (isRecord(value)) {
    const code =
      value.code ??
      (typeof value.message === "string" ? value.message : undefined) ??
      value.error;

    if (typeof code === "string" && code.trim().length > 0) {
      return sanitizeErrorCode(code);
    }
  }

  return `HTTP_${status}`;
}

function sanitizeErrorCode(value: string): ApiErrorCode {
  const normalized = value
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 80);

  return normalized.length > 0 ? normalized : "API_ERROR";
}

function messageForStatus(status: number, code: ApiErrorCode): string {
  if (status === 401) {
    return "Authentication failed.";
  }

  if (status === 403) {
    return "You do not have permission to perform this action.";
  }

  if (status === 404) {
    return "The requested resource was not found.";
  }

  if (status >= 500) {
    return "The API is unavailable.";
  }

  return code;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
