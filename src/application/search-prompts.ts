import { Catalog, Prompt } from "../domain/catalog";
import { PromptSearchCriteria, searchPrompts } from "../domain/search";

export type { PromptSearchCriteria };

export function searchCatalogPrompts(
  catalog: Catalog,
  queryOrCriteria: string | PromptSearchCriteria,
): readonly Prompt[] {
  return searchPrompts(catalog.prompts, queryOrCriteria);
}
