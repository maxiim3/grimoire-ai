/**
 * Strips diacritics, lowercases, and trims text while preserving hyphens
 * for accent- and case-insensitive search and word-boundary synonym matching.
 */
export function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * Splits normalized text into word tokens while keeping hyphenated identifiers intact.
 */
export function tokenizeWords(normalizedText: string): readonly string[] {
  return normalizedText.split(/[^a-z0-9-]+/).filter((word) => word.length > 0);
}

/**
 * Splits a raw user query into normalized non-empty whitespace tokens.
 */
export function normalizeQueryTokens(rawQuery: string): readonly string[] {
  const trimmed = rawQuery.trim();
  if (trimmed.length === 0) {
    return [];
  }
  return normalizeForSearch(trimmed).split(/\s+/);
}

/**
 * Normalizes text for compact index storage by stripping diacritics,
 * lowercasing, replacing hyphens with spaces, and collapsing whitespace.
 */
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

/**
 * Joins and normalizes multiple text parts into a single space-separated string.
 */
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
