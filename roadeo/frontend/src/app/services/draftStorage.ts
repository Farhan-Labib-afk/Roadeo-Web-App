type StoredDraftEnvelope<T> = {
  savedAt: string;
  value: T;
  version: number;
};

const CURRENT_DRAFT_VERSION = 1;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function readStoredDraft<T>(storageKey: string): StoredDraftEnvelope<T> | null {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    const record = asRecord(parsed);
    if (!record || typeof record.savedAt !== "string" || !("value" in record)) {
      localStorage.removeItem(storageKey);
      return null;
    }

    return {
      savedAt: record.savedAt,
      value: record.value as T,
      version: typeof record.version === "number" ? record.version : CURRENT_DRAFT_VERSION,
    };
  } catch {
    localStorage.removeItem(storageKey);
    return null;
  }
}

export function writeStoredDraft<T>(storageKey: string, value: T): StoredDraftEnvelope<T> | null {
  const envelope: StoredDraftEnvelope<T> = {
    savedAt: new Date().toISOString(),
    value,
    version: CURRENT_DRAFT_VERSION,
  };

  try {
    localStorage.setItem(storageKey, JSON.stringify(envelope));
    return envelope;
  } catch {
    return null;
  }
}

export function clearStoredDraft(storageKey: string): void {
  localStorage.removeItem(storageKey);
}
