export interface CatalogUrlState {
  readonly query: string;
  readonly categoryId: string | null;
  readonly tagIds: readonly string[];
  readonly fields: Readonly<Record<string, string>>;
}

export interface CatalogUrlParts {
  readonly search?: string;
  readonly hash?: string;
}

export interface SerializedCatalogUrl {
  readonly search: string;
  readonly hash: string;
  readonly full: string;
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const FIELD_NAME_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_QUERY_LENGTH = 200;
const MAX_FIELD_VALUE_LENGTH = 4000;

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value) && !FORBIDDEN_KEYS.has(value.toLowerCase());
}

function isValidFieldName(name: string): boolean {
  return FIELD_NAME_PATTERN.test(name) && !FORBIDDEN_KEYS.has(name);
}

function splitInput(input: string | CatalogUrlParts): {
  readonly search: string;
  readonly hash: string;
} {
  if (typeof input !== "string") {
    return {
      search: input.search ?? "",
      hash: input.hash ?? "",
    };
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { search: "", hash: "" };
  }

  const hashIndex = trimmed.indexOf("#");
  const beforeHash = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : trimmed.slice(hashIndex);

  const queryIndex = beforeHash.indexOf("?");
  const search = queryIndex === -1 ? "" : beforeHash.slice(queryIndex);

  return { search, hash };
}

function parseRawPairs(raw: string): Array<readonly [string, string]> {
  const cleaned = raw.replace(/^[?#]+/, "");
  if (cleaned.length === 0) {
    return [];
  }

  const pairs: Array<readonly [string, string]> = [];
  for (const segment of cleaned.split("&")) {
    if (segment.length === 0) {
      continue;
    }
    const eqIndex = segment.indexOf("=");
    if (eqIndex === -1) {
      pairs.push([safeDecode(segment), ""]);
    } else {
      const key = safeDecode(segment.slice(0, eqIndex));
      const value = safeDecode(segment.slice(eqIndex + 1));
      pairs.push([key, value]);
    }
  }
  return pairs;
}

export function parseCatalogUrl(
  input: string | CatalogUrlParts,
): CatalogUrlState {
  const { search, hash } = splitInput(input);

  let query = "";
  let categoryId: string | null = null;
  const tagIds: string[] = [];
  const seenTags = new Set<string>();

  for (const [key, rawValue] of parseRawPairs(search)) {
    if (key === "q") {
      const trimmed = rawValue.trim();
      if (trimmed.length > 0) {
        query = trimmed.slice(0, MAX_QUERY_LENGTH);
      }
    } else if (key === "category") {
      const candidate = rawValue.trim();
      if (isValidSlug(candidate)) {
        categoryId = candidate;
      }
    } else if (key === "tag") {
      for (const part of rawValue.split(",")) {
        const candidate = part.trim();
        if (isValidSlug(candidate) && !seenTags.has(candidate)) {
          seenTags.add(candidate);
          tagIds.push(candidate);
        }
      }
    }
    // Intentionally ignore any `f.*` parameters in the query string:
    // Field values MUST only be read from the URL hash fragment.
  }

  const fields: Record<string, string> = {};
  for (const [key, rawValue] of parseRawPairs(hash)) {
    if (!key.startsWith("f.")) {
      continue;
    }
    const fieldName = key.slice(2);
    if (!isValidFieldName(fieldName)) {
      continue;
    }
    if (rawValue.trim().length === 0) {
      continue;
    }
    Object.defineProperty(fields, fieldName, {
      value: rawValue.slice(0, MAX_FIELD_VALUE_LENGTH),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }

  return {
    query,
    categoryId,
    tagIds,
    fields,
  };
}

export function serializeCatalogUrl(
  state: Partial<CatalogUrlState>,
): SerializedCatalogUrl {
  const queryParts: string[] = [];

  const trimmedQuery = (state.query ?? "").trim();
  if (trimmedQuery.length > 0) {
    queryParts.push(
      `q=${encodeURIComponent(trimmedQuery.slice(0, MAX_QUERY_LENGTH))}`,
    );
  }

  const rawCategory = state.categoryId?.trim() ?? "";
  if (rawCategory.length > 0 && isValidSlug(rawCategory)) {
    queryParts.push(`category=${encodeURIComponent(rawCategory)}`);
  }

  const seenTags = new Set<string>();
  for (const rawTag of state.tagIds ?? []) {
    const candidate = rawTag.trim();
    if (isValidSlug(candidate) && !seenTags.has(candidate)) {
      seenTags.add(candidate);
      queryParts.push(`tag=${encodeURIComponent(candidate)}`);
    }
  }

  const hashParts: string[] = [];
  if (state.fields) {
    for (const [fieldName, rawValue] of Object.entries(state.fields)) {
      if (!isValidFieldName(fieldName)) {
        continue;
      }
      if (typeof rawValue !== "string" || rawValue.trim().length === 0) {
        continue;
      }
      hashParts.push(
        `f.${encodeURIComponent(fieldName)}=${encodeURIComponent(rawValue.slice(0, MAX_FIELD_VALUE_LENGTH))}`,
      );
    }
  }

  const search = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
  const hash = hashParts.length > 0 ? `#${hashParts.join("&")}` : "";

  return {
    search,
    hash,
    full: `${search}${hash}`,
  };
}
