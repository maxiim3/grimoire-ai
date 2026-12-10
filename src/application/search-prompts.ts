import { Catalog, Prompt } from "../domain/catalog";
import { searchPrompts } from "../domain/search";

export function searchCatalogPrompts(
  catalog: Catalog,
  query: string,
): readonly Prompt[] {
  return searchPrompts(catalog.prompts, query);
}
