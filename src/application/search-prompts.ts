import { Catalog, Prompt, TagId } from "../domain/catalog";
import {
  PromptSearchCriteria,
  PromptSearchOptions,
  searchPrompts,
} from "../domain/search";

export type { PromptSearchCriteria, PromptSearchOptions };
export { searchPrompts };

export function searchCatalogPrompts(
  catalog: Catalog,
  queryOrCriteria: string | PromptSearchCriteria,
): readonly Prompt[] {
  const tagLabels = new Map<TagId, string>(
    catalog.config.tags.map((tag) => [tag.id, tag.label]),
  );
  return searchPrompts(catalog.prompts, queryOrCriteria, { tagLabels });
}
