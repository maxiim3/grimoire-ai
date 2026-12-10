import { CategoryId, Prompt, TagId } from "./catalog";

export interface PromptSearchCriteria {
  readonly query?: string;
  readonly categoryId?: CategoryId;
  readonly tagId?: TagId;
}

export interface PromptSearchOptions {
  readonly tagLabels?: ReadonlyMap<TagId, string>;
}

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function searchPrompts(
  prompts: readonly Prompt[],
  queryOrCriteria: string | PromptSearchCriteria,
  options?: PromptSearchOptions,
): readonly Prompt[] {
  const criteria: PromptSearchCriteria =
    typeof queryOrCriteria === "string"
      ? { query: queryOrCriteria }
      : queryOrCriteria;

  const normalizedQuery = normalizeForSearch((criteria.query ?? "").trim());
  const { categoryId, tagId } = criteria;
  const tagLabels = options?.tagLabels;

  if (normalizedQuery.length === 0 && !categoryId && !tagId) {
    return prompts;
  }

  return prompts.filter((prompt) => {
    if (categoryId && prompt.category !== categoryId) {
      return false;
    }

    if (tagId && !prompt.tags.includes(tagId)) {
      return false;
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const resolvedTagLabels = tagLabels
      ? prompt.tags
          .map((tag) => tagLabels.get(tag))
          .filter((label): label is string => label !== undefined)
      : [];

    const searchableFields = [
      prompt.title,
      prompt.keyword,
      prompt.usageNote,
      prompt.content,
      ...prompt.tags,
      ...resolvedTagLabels,
    ];

    return searchableFields.some((field) =>
      normalizeForSearch(field).includes(normalizedQuery),
    );
  });
}
