import type { User, UserRole } from "../types";
import { clearAuthToken, readAuthToken, writeAuthToken } from "./authStorage";

const DEFAULT_API_BASE_URL = "http://localhost:4000";

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

type AuthUserResponse = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string | null;
  createdAt?: string;
};

type AuthEnvelope = {
  data?: {
    token?: string;
    user?: AuthUserResponse;
  };
  token?: string;
  user?: AuthUserResponse;
};

type CurrentUserEnvelope = {
  data?: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    phone?: string | null;
    createdAt?: string;
  };
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string | null;
  createdAt?: string;
};

export type RegisterPayload = {
  email: string;
  password: string;
  name: string;
  role: Exclude<UserRole, "admin">;
  phone?: string;
};

export class AuthServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = "AuthServiceError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL as string | undefined;
  return (envUrl && envUrl.trim() ? envUrl : DEFAULT_API_BASE_URL).replace(/\/$/, "");
}

function buildUrl(path: string): string {
  return new URL(path, getApiBaseUrl()).toString();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function parseResponse(text: string): unknown {
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function normalizeApiError(status: number, payload: unknown): AuthServiceError {
  const record = asRecord(payload) as ApiErrorEnvelope | null;
  const code = record?.error?.code ?? "REQUEST_FAILED";
  const message = record?.error?.message ?? `Request failed with status ${status}`;
  return new AuthServiceError(message, status, code, record?.error?.details);
}

function normalizeUser(value: unknown): User {
  const record = asRecord(value);
  if (!record) {
    throw new Error("Invalid auth payload: expected user object");
  }

  const id = readOptionalString(record.id);
  const email = readOptionalString(record.email);
  const name = readOptionalString(record.name);
  const role = record.role;

  if (!id || !email || !name || (role !== "renter" && role !== "rentee" && role !== "admin")) {
    throw new Error("Invalid auth payload: missing user fields");
  }

  return {
    id,
    email,
    name,
    role,
    accountStatus:
      record.accountStatus === "active" || record.accountStatus === "suspended"
        ? record.accountStatus
        : undefined,
    accountStatusReason: readOptionalString(record.accountStatusReason),
    phone: readOptionalString(record.phone),
    createdAt: readOptionalString(record.createdAt) ?? new Date(0).toISOString(),
  };
}

function unwrapDataEnvelope<T>(value: T | { data?: T }): T {
  const record = asRecord(value);
  return (record?.data as T | undefined) ?? (value as T);
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });

  const payload = parseResponse(await response.text());

  if (!response.ok) {
    throw normalizeApiError(response.status, payload);
  }

  return payload as T;
}

export async function loginWithBackend(
  email: string,
  password: string,
): Promise<User> {
  const payload = unwrapDataEnvelope(await requestJson<AuthEnvelope>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
    }),
  }));

  if (!payload.token || !payload.user) {
    throw new Error("Invalid auth payload: missing token or user");
  }

  writeAuthToken(payload.token);
  return normalizeUser(payload.user);
}

export async function registerWithBackend(input: RegisterPayload): Promise<void> {
  await requestJson<AuthEnvelope>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      name: input.name.trim(),
      role: input.role,
      ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
    }),
  });
}

export async function fetchCurrentUser(options: { token?: string } = {}): Promise<User> {
  const token = options.token ?? readAuthToken();
  if (!token) {
    throw new AuthServiceError("Missing authentication token", 401, "TOKEN_MISSING");
  }

  const payload = unwrapDataEnvelope(await requestJson<CurrentUserEnvelope>("/api/me", {
    method: "GET",
  }, token));

  return normalizeUser(payload);
}

export async function logoutFromBackend(): Promise<void> {
  const token = readAuthToken();
  clearAuthToken();

  if (!token) return;

  try {
    await fetch(buildUrl("/api/auth/logout"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Server unreachable is fine — token is already cleared locally
  }
}

/** @deprecated Use logoutFromBackend instead */
export function logoutFromBackendStorage(): void {
  clearAuthToken();
}
