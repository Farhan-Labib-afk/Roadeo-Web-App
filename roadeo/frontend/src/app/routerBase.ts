export function normalizeBasePath(value: string | undefined): string {
  if (!value) {
    return "/";
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return "/";
  }

  let normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  normalized = normalized.replace(/\/{2,}/g, "/");

  if (!normalized.endsWith("/")) {
    normalized = `${normalized}/`;
  }

  return normalized;
}

export function routerBasenameFromBaseUrl(value: string | undefined): string {
  const normalized = normalizeBasePath(value);
  return normalized === "/" ? normalized : normalized.slice(0, -1);
}
