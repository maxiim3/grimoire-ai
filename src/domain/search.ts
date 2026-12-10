import { Prompt } from "./catalog";

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function searchPrompts(
  prompts: readonly Prompt[],
  query: string,
): readonly Prompt[] {
  const normalizedQuery = normalizeForSearch(query.trim());
  if (normalizedQuery.length === 0) {
    return prompts;
  }

  return prompts.filter((prompt) => {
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
