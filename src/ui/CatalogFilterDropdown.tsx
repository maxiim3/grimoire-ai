import { List } from "@raycast/api";
import { CatalogConfig } from "../domain/catalog";
import {
  ALL_CATALOG_FILTER,
  CatalogFilter,
  decodeCatalogFilter,
  encodeCatalogFilter,
} from "./catalog-filter";

interface CatalogFilterDropdownProps {
  readonly config: CatalogConfig | null;
  readonly value: CatalogFilter;
  readonly onChange: (filter: CatalogFilter) => void;
}

export function CatalogFilterDropdown({
  config,
  value,
  onChange,
}: CatalogFilterDropdownProps) {
  return (
    <List.Dropdown
      tooltip="Filtrer par catégorie ou tag"
      value={encodeCatalogFilter(value)}
      onChange={(rawValue) => onChange(decodeCatalogFilter(rawValue))}
    >
      <List.Dropdown.Item
        title="Tous"
        value={encodeCatalogFilter(ALL_CATALOG_FILTER)}
      />
      {config ? (
        <>
          <List.Dropdown.Section title="Catégories">
            {config.categories.map((category) => (
              <List.Dropdown.Item
                key={category.id}
                title={category.label}
                value={encodeCatalogFilter({
                  kind: "category",
                  categoryId: category.id,
                })}
              />
            ))}
          </List.Dropdown.Section>
          <List.Dropdown.Section title="Tags">
            {config.tags.map((tag) => (
              <List.Dropdown.Item
                key={tag.id}
                title={tag.label}
                value={encodeCatalogFilter({ kind: "tag", tagId: tag.id })}
              />
            ))}
          </List.Dropdown.Section>
        </>
      ) : null}
    </List.Dropdown>
  );
}
