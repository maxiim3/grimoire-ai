import { Catalog, CategoryId, Prompt, TagId } from "../domain/catalog";
import {
  PromptSearchCriteria,
  PromptSearchOptions,
  searchPrompts,
} from "../domain/search";

export type { PromptSearchCriteria, PromptSearchOptions };
export { searchPrompts };

/**
 * Searches a loaded Catalog using its configured Category and Tag display labels
 * in addition to Prompt titles, usage notes, Context tags, and content.
 */
export function searchCatalogPrompts(
  catalog: Catalog,
  queryOrCriteria: string | PromptSearchCriteria,
): readonly Prompt[] {
  const categoryLabels = new Map<CategoryId, string>(
    catalog.config.categories.map((category) => [category.id, category.label]),
  );
  const tagLabels = new Map<TagId, string>(
    catalog.config.tags.map((tag) => [tag.id, tag.label]),
  );
  return searchPrompts(catalog.prompts, queryOrCriteria, {
    categoryLabels,
    tagLabels,
  });
}
