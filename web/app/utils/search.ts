import type { WebPrompt } from "./catalog";

export interface CatalogFilterState {
  readonly query: string;
  readonly categoryId: string | null;
  readonly tagIds: readonly string[];
}

export interface KeyboardShortcutTargetLike {
  readonly tagName?: string;
  readonly isContentEditable?: boolean;
  readonly closest?: (selector: string) => unknown;
}

export interface KeyboardShortcutEventLike {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly defaultPrevented?: boolean;
  readonly target: KeyboardShortcutTargetLike | null;
}

const EDITABLE_TAG_NAMES = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function normalizeHyphensAsSpaces(value: string): string {
  return value.replace(/-/g, " ");
}

function buildSearchableText(prompt: WebPrompt): readonly string[] {
  const searchableTexts = [
    prompt.title,
    prompt.usageNote,
    prompt.rawContent,
    ...prompt.contextTags,
  ];
  return searchableTexts.map((text) => normalizeForSearch(text));
}

function tokenMatchesAny(
  token: string,
  normalizedTexts: readonly string[],
): boolean {
  const spacedToken = normalizeHyphensAsSpaces(token);
  for (const text of normalizedTexts) {
    if (
      text.includes(token) ||
      normalizeHyphensAsSpaces(text).includes(spacedToken)
    ) {
      return true;
    }
  }
  return false;
}

export function createDefaultFilters(): CatalogFilterState {
  return {
    query: "",
    categoryId: null,
    tagIds: [],
  };
}

export function hasActiveFilters(filters: CatalogFilterState): boolean {
  return (
    filters.query.trim().length > 0 ||
    filters.categoryId !== null ||
    filters.tagIds.length > 0
  );
}

export function filterPrompts(
  prompts: readonly WebPrompt[],
  filters: CatalogFilterState,
): readonly WebPrompt[] {
  const normalizedQuery = normalizeForSearch(filters.query.trim());
  const tokens = normalizedQuery.length > 0 ? normalizedQuery.split(/\s+/) : [];
  const { categoryId, tagIds } = filters;

  if (tokens.length === 0 && categoryId === null && tagIds.length === 0) {
    return prompts;
  }

  return prompts.filter((prompt) => {
    if (categoryId !== null && prompt.category.id !== categoryId) {
      return false;
    }

    if (
      tagIds.length > 0 &&
      !tagIds.every((tagId) => prompt.tags.some((tag) => tag.id === tagId))
    ) {
      return false;
    }

    if (tokens.length === 0) {
      return true;
    }

    const searchableTexts = buildSearchableText(prompt);
    return tokens.every((token) => tokenMatchesAny(token, searchableTexts));
  });
}

function isEditableTarget(target: KeyboardShortcutTargetLike | null): boolean {
  if (!target) {
    return false;
  }

  if (
    typeof target.tagName === "string" &&
    EDITABLE_TAG_NAMES.has(target.tagName.toUpperCase())
  ) {
    return true;
  }

  if (target.isContentEditable === true) {
    return true;
  }

  if (
    typeof target.closest === "function" &&
    target.closest('[contenteditable=""], [contenteditable="true"]')
  ) {
    return true;
  }

  return false;
}

export function shouldFocusSearchOnKeydown(
  event: KeyboardShortcutEventLike,
): boolean {
  if (
    event.key !== "/" ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.defaultPrevented
  ) {
    return false;
  }

  return !isEditableTarget(event.target);
}
