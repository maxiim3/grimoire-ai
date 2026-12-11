export function normalizeSearchText(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return "";
  }
  return trimmed
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeSearchParts(parts: readonly string[]): string {
  const normalized: string[] = [];
  for (const part of parts) {
    const clean = normalizeSearchText(part);
    if (clean.length > 0) {
      normalized.push(clean);
    }
  }
  return normalized.join(" ");
}
