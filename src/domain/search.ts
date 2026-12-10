import { CategoryId, Prompt, TagId } from "./catalog";

export interface PromptSearchCriteria {
  readonly query?: string;
  readonly categoryId?: CategoryId;
  readonly tagId?: TagId;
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
): readonly Prompt[] {
  const criteria: PromptSearchCriteria =
    typeof queryOrCriteria === "string"
      ? { query: queryOrCriteria }
      : queryOrCriteria;

  const normalizedQuery = normalizeForSearch((criteria.query ?? "").trim());
  const { categoryId, tagId } = criteria;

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

    const searchableFields = [
      prompt.title,
      prompt.keyword,
      prompt.usageNote,
      prompt.content,
      ...prompt.tags,
    ];

    return searchableFields.some((field) =>
      normalizeForSearch(field).includes(normalizedQuery),
    );
  });
}
