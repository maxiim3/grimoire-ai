import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { useMemo, useState } from "react";
import { searchCatalogPrompts } from "../application/search-prompts";
import { Catalog, Prompt } from "../domain/catalog";

interface PromptListViewProps {
  readonly catalog: Catalog | null;
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
}

export function PromptListView({
  catalog,
  isLoading,
  errorMessage,
}: PromptListViewProps) {
  const [searchText, setSearchText] = useState("");

  const categoryLabels = useMemo(() => {
    const map = new Map<string, string>();
    if (catalog) {
      for (const category of catalog.config.categories) {
        map.set(category.id, category.label);
      }
    }
    return map;
  }, [catalog]);

  const prompts: readonly Prompt[] = useMemo(() => {
    if (!catalog) {
      return [];
    }
    return searchCatalogPrompts(catalog, searchText);
  }, [catalog, searchText]);

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Rechercher par titre, mot-clé (::debug), usage ou tag..."
      throttle
    >
      {errorMessage ? (
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Erreur de chargement du catalogue"
          description={errorMessage}
        />
      ) : prompts.length === 0 && !isLoading ? (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title="Aucun prompt trouvé"
          description="Essaie un autre mot-clé, titre ou tag."
        />
      ) : (
        prompts.map((prompt) => {
          const categoryLabel =
            categoryLabels.get(prompt.category) ?? prompt.category;
          const accessories: List.Item.Accessory[] = [
            { tag: prompt.keyword },
            { text: categoryLabel },
          ];

          return (
            <List.Item
              key={prompt.id}
              title={prompt.title}
              subtitle={prompt.usageNote}
              accessories={accessories}
              actions={
                <ActionPanel>
                  <Action.Paste
                    title="Coller le prompt"
                    content={prompt.content}
                  />
                  <Action.CopyToClipboard
                    title="Copier le prompt"
                    content={prompt.content}
                  />
                </ActionPanel>
              }
            />
          );
        })
      )}
    </List>
  );
}
