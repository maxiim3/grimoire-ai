import { Catalog, Prompt } from "./catalog";
import { replaceFieldOccurrences } from "./fields";

export interface RaycastSnippet {
  readonly name: string;
  readonly text: string;
  readonly keyword: string;
}

export interface ConvertedSnippetText {
  readonly text: string;
  readonly convertedFieldsCount: number;
}

export function convertFieldsToRaycastArguments(
  content: string,
): ConvertedSnippetText {
  const { content: text, replacedCount } = replaceFieldOccurrences(
    content,
    (occurrence) => `{argument name="${occurrence.name}"}`,
  );
  return {
    text,
    convertedFieldsCount: replacedCount,
  };
}

export interface BuiltRaycastSnippets {
  readonly snippets: readonly RaycastSnippet[];
  readonly convertedFieldsCount: number;
}

export function buildRaycastSnippets(catalog: Catalog): BuiltRaycastSnippets {
  const categoryById = new Map(
    catalog.config.categories.map((category) => [category.id, category]),
  );

  const sortedPrompts = [...catalog.prompts].sort((a: Prompt, b: Prompt) => {
    const orderA =
      categoryById.get(a.category)?.order ?? Number.MAX_SAFE_INTEGER;
    const orderB =
      categoryById.get(b.category)?.order ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return a.title.localeCompare(b.title, "fr");
  });

  let totalConvertedFields = 0;
  const snippets: RaycastSnippet[] = sortedPrompts.map((prompt) => {
    const categoryLabel = categoryById.get(prompt.category)?.label;
    const name = categoryLabel
      ? `${categoryLabel} · ${prompt.title}`
      : prompt.title;
    const { text, convertedFieldsCount } = convertFieldsToRaycastArguments(
      prompt.content,
    );
    totalConvertedFields += convertedFieldsCount;

    return {
      name,
      text,
      keyword: prompt.keyword,
    };
  });

  return {
    snippets,
    convertedFieldsCount: totalConvertedFields,
  };
}
