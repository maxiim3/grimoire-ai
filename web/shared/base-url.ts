export function normalizeBaseUrl(rawBaseUrl?: string): string {
  const trimmed = rawBaseUrl?.trim() ?? "";
  if (trimmed.length === 0) {
    return "/";
  }

  const collapsed = trimmed.replace(/\/+/g, "/");
  const stripped = collapsed.replace(/^\/+|\/+$/g, "");
  if (stripped.length === 0) {
    return "/";
  }

  return `/${stripped}/`;
}
