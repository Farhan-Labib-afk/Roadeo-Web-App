import type { UserRole } from "../types";

function normalizePathValue(value?: string | null): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function buildInboxPath(
  role: UserRole,
  threadId?: string | null,
  options: { carId?: string | null } = {},
): string {
  const basePath = `/${role}/messages`;
  const normalizedThreadId = normalizePathValue(threadId);
  const normalizedCarId = normalizePathValue(options.carId);
  const path = normalizedThreadId
    ? `${basePath}/${encodeURIComponent(normalizedThreadId)}`
    : basePath;

  if (!normalizedCarId) {
    return path;
  }

  const params = new URLSearchParams({ carId: normalizedCarId });
  return `${path}?${params.toString()}`;
}

export function readLegacyInboxConversationId(search: string): string | null {
  return normalizePathValue(new URLSearchParams(search).get("conversation"));
}

export function readInboxCarId(search: string): string | null {
  return normalizePathValue(new URLSearchParams(search).get("carId"));
}
