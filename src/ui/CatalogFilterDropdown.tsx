import { Icon, List } from "@raycast/api";
import { CatalogConfig } from "../domain/catalog";
import {
  ALL_CATALOG_FILTER,
  CatalogFilter,
  decodeCatalogFilter,
  encodeCatalogFilter,
} from "./catalog-filter";
import { getCategoryVisual, getTagColor } from "./sdlc-theme";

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
      tooltip="Filtrer par phase SDLC ou tag"
      value={encodeCatalogFilter(value)}
      onChange={(rawValue) => onChange(decodeCatalogFilter(rawValue))}
    >
      <List.Dropdown.Item
        title="Tous"
        icon={Icon.AppWindowList}
        value={encodeCatalogFilter(ALL_CATALOG_FILTER)}
      />
      {config ? (
        <>
          <List.Dropdown.Section title="Phases SDLC">
            {config.categories.map((category) => {
              const visual = getCategoryVisual(category.id);
              return (
                <List.Dropdown.Item
                  key={category.id}
                  title={category.label}
                  icon={{ source: visual.icon, tintColor: visual.color }}
                  value={encodeCatalogFilter({
                    kind: "category",
                    categoryId: category.id,
                  })}
                />
              );
            })}
          </List.Dropdown.Section>
          <List.Dropdown.Section title="Tags">
            {config.tags.map((tag) => (
              <List.Dropdown.Item
                key={tag.id}
                title={tag.label}
                icon={{ source: Icon.Tag, tintColor: getTagColor(tag.id) }}
                value={encodeCatalogFilter({ kind: "tag", tagId: tag.id })}
              />
            ))}
          </List.Dropdown.Section>
        </>
      ) : null}
    </List.Dropdown>
  );
}
