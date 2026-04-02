/**
 * Shared API client for Roadeo.
 *
 * Single place for:
 *   - Base URL resolution
 *   - Bearer token injection
 *   - JSON body serialization
 *   - { data } success-envelope unwrapping
 *   - { error } failure-envelope normalization
 *
 * Used by AuthContext for auth endpoints. Generic enough for profile,
 * cars, inventory, booking, and messaging migrations in later tickets.
 */

// ─── Token storage ────────────────────────────────────────────────────────────

/**
 * Single dedicated key for the JWT.
 * Matches the primary key already used by bookingService.ts so both
 * services read from the same token without coordination overhead.
 */
const TOKEN_KEY = 'roadeo_auth_token';

/** Read the stored JWT. Returns null if absent. */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

/** Persist a JWT to localStorage. */
export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

/** Remove the stored JWT — called on logout or on 401 session failure. */
export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// ─── Error type ───────────────────────────────────────────────────────────────

/**
 * Typed error thrown for all non-2xx backend responses.
 *
 * status  — HTTP status code (e.g. 401, 404, 422)
 * code    — Backend error code string (e.g. 'INVALID_CREDENTIALS')
 * message — Human-readable message from the backend
 * details — Optional extra context from the backend
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  } 

  /** True when the session has expired or the token is invalid. */
  isAuthError(): boolean {
    return this.status === 401;
  }

  /** True when the server rejected due to missing permissions. */
  isPermissionError(): boolean {
    return this.status === 403;
  }

  /** True when the server returned a validation failure. */
  isValidationError(): boolean {
    return this.status === 400 || this.status === 422;
  }
}

// ─── Core fetch wrapper ───────────────────────────────────────────────────────

/**
 * Base URL for all API requests.
 * Reads VITE_API_URL from the environment first (matches bookingService.ts
 * pattern), then falls back to /api which the Vite dev proxy and nginx
 * production proxy both forward to the Express backend.
 */
function getBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.replace(/\/$/, '');
  return '/api';
}

export type FetchOptions = Omit<RequestInit, 'headers'> & {
  /** Typed query-string parameters — undefined values are omitted. */
  query?: Record<string, string | number | boolean | undefined>;
  /** Extra headers merged in alongside the auto-injected Authorization. */
  headers?: Record<string, string>;
};

/**
 * Typed fetch wrapper.
 *
 * - Injects `Authorization: Bearer <token>` when a token is stored.
 * - Unwraps `{ data: T }` success envelopes automatically.
 * - Throws `ApiError` on non-2xx responses with backend error details.
 *
 * @example
 * const user = await apiFetch<User>('/auth/session');
 * const result = await apiFetch<AuthResponse>('/auth/login', {
 *   method: 'POST',
 *   body: JSON.stringify({ email, password }),
 * });
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const { query, headers: extraHeaders, ...init } = options;

  // Build URL — prepend base and append query string
  const base = getBaseUrl();
  // path may already start with /api (from older callers) — avoid doubling
  const cleanPath = path.startsWith('/api/') ? path.slice(4) : path;
  let url = `${base}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;

  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, String(value));
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  // Inject Bearer token when available
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders,
  };

  const response = await fetch(url, { ...init, headers });

  // Parse error details from the standard { error: { code, message } } envelope
  if (!response.ok) {
    let code = 'REQUEST_FAILED';
    let message = `Request failed with status ${response.status}`;
    let details: unknown;

    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string; details?: unknown };
      };
      if (body?.error?.code)    code    = body.error.code;
      if (body?.error?.message) message = body.error.message;
      if (body?.error?.details) details = body.error.details;
    } catch {
      // Keep defaults if body is not parseable JSON
    }

    throw new ApiError(response.status, code, message, details);
  }

  // 204 No Content
  if (response.status === 204) return undefined as T;

  const payload = (await response.json()) as unknown;

  // Unwrap { data: T } success envelopes (used by messaging routes)
  if (
    payload !== null &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    'data' in (payload as object)
  ) {
    return (payload as { data: T }).data;
  }

  return payload as T;
}