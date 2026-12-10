import { List } from "@raycast/api";
import { CatalogConfig } from "../domain/catalog";

interface CatalogFilterDropdownProps {
  readonly config: CatalogConfig | null;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

export function CatalogFilterDropdown({
  config,
  value,
  onChange,
}: CatalogFilterDropdownProps) {
  return (
    <List.Dropdown
      tooltip="Filtrer par catégorie ou tag"
      value={value}
      onChange={onChange}
    >
      <List.Dropdown.Item title="Tous" value="all" />
      {config ? (
        <>
          <List.Dropdown.Section title="Catégories">
            {config.categories.map((category) => (
              <List.Dropdown.Item
                key={category.id}
                title={category.label}
                value={`category:${category.id}`}
              />
            ))}
          </List.Dropdown.Section>
          <List.Dropdown.Section title="Tags">
            {config.tags.map((tag) => (
              <List.Dropdown.Item
                key={tag.id}
                title={tag.label}
                value={`tag:${tag.id}`}
              />
            ))}
          </List.Dropdown.Section>
        </>
      ) : null}
    </List.Dropdown>
  );
}
