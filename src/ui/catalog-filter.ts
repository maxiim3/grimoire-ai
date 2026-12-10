import { CategoryId, TagId } from "../domain/catalog";
import { PromptSearchCriteria } from "../domain/search";

export type CatalogFilter =
  | { readonly kind: "all" }
  | { readonly kind: "category"; readonly categoryId: CategoryId }
  | { readonly kind: "tag"; readonly tagId: TagId };

export const ALL_CATALOG_FILTER: CatalogFilter = { kind: "all" };

const ALL_VALUE = "all";
const CATEGORY_PREFIX = "category:";
const TAG_PREFIX = "tag:";

export function encodeCatalogFilter(filter: CatalogFilter): string {
  switch (filter.kind) {
    case "all":
      return ALL_VALUE;
    case "category":
      return `${CATEGORY_PREFIX}${filter.categoryId}`;
    case "tag":
      return `${TAG_PREFIX}${filter.tagId}`;
  }
}

export function decodeCatalogFilter(value: string): CatalogFilter {
  if (value.startsWith(CATEGORY_PREFIX)) {
    return {
      kind: "category",
      categoryId: value.slice(CATEGORY_PREFIX.length),
    };
  }
  if (value.startsWith(TAG_PREFIX)) {
    return {
      kind: "tag",
      tagId: value.slice(TAG_PREFIX.length),
    };
  }
  return ALL_CATALOG_FILTER;
}

export function toPromptSearchCriteria(
  query: string,
  filter: CatalogFilter,
): PromptSearchCriteria {
  switch (filter.kind) {
    case "all":
      return { query };
    case "category":
      return { query, categoryId: filter.categoryId };
    case "tag":
      return { query, tagId: filter.tagId };
  }
}
