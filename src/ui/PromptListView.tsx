import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  List,
  showToast,
  Toast,
} from "@raycast/api";
import { useFrecencySorting } from "@raycast/utils";
import { useMemo, useState } from "react";
import { getPromptFields } from "../application/render-prompt";
import {
  PromptSearchCriteria,
  searchCatalogPrompts,
} from "../application/search-prompts";
import { Catalog, Prompt, TagId } from "../domain/catalog";
import { partitionPromptsByFavorites } from "../domain/favorites";
import { CatalogFilterDropdown } from "./CatalogFilterDropdown";
import { PromptDetail } from "./PromptDetail";
import { PromptFieldForm } from "./PromptFieldForm";

interface PromptListViewProps {
  readonly catalog: Catalog | null;
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
  readonly favoriteIds: readonly string[];
  readonly onToggleFavorite: (promptId: string) => Promise<void>;
}

function buildSearchCriteria(
  searchText: string,
  dropdownValue: string,
): PromptSearchCriteria {
  if (dropdownValue.startsWith("category:")) {
    return {
      query: searchText,
      categoryId: dropdownValue.slice("category:".length),
    };
  }
  if (dropdownValue.startsWith("tag:")) {
    return {
      query: searchText,
      tagId: dropdownValue.slice("tag:".length),
    };
  }
  return { query: searchText };
}

export function PromptListView({
  catalog,
  isLoading,
  errorMessage,
  favoriteIds,
  onToggleFavorite,
}: PromptListViewProps) {
  const [searchText, setSearchText] = useState("");
  const [filterValue, setFilterValue] = useState("all");

  const categoryLabels = useMemo(() => {
    const map = new Map<string, string>();
    if (catalog) {
      for (const category of catalog.config.categories) {
        map.set(category.id, category.label);
      }
    }
    return map;
  }, [catalog]);

  const tagLabels = useMemo(() => {
    const map = new Map<TagId, string>();
    if (catalog) {
      for (const tag of catalog.config.tags) {
        map.set(tag.id, tag.label);
      }
    }
    return map;
  }, [catalog]);

  const allPrompts = useMemo(
    () => (catalog ? [...catalog.prompts] : []),
    [catalog],
  );

  const {
    data: sortedPrompts,
    visitItem,
    resetRanking,
  } = useFrecencySorting(allPrompts, {
    namespace: "grimoire-prompts",
    key: (prompt) => prompt.id,
  });

  const filteredPrompts: readonly Prompt[] = useMemo(() => {
    if (!catalog) {
      return [];
    }
    const criteria = buildSearchCriteria(searchText, filterValue);
    return searchCatalogPrompts(
      { config: catalog.config, prompts: sortedPrompts },
      criteria,
    );
  }, [catalog, sortedPrompts, searchText, filterValue]);

  const { favorites, others } = useMemo(
    () => partitionPromptsByFavorites(filteredPrompts, favoriteIds),
    [filteredPrompts, favoriteIds],
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  async function handleResetRanking(prompt: Prompt) {
    await resetRanking(prompt);
    await showToast({
      style: Toast.Style.Success,
      title: "Classement réinitialisé",
      message: prompt.title,
    });
  }

  function renderPromptItem(prompt: Prompt) {
    const isFavorite = favoriteSet.has(prompt.id);
    const categoryLabel =
      categoryLabels.get(prompt.category) ?? prompt.category;
    const fields = getPromptFields(prompt);

    return (
      <List.Item
        key={prompt.id}
        icon={
          isFavorite
            ? { source: Icon.Star, tintColor: Color.Yellow }
            : undefined
        }
        title={prompt.title}
        accessories={[{ tag: prompt.keyword }]}
        detail={
          <PromptDetail
            prompt={prompt}
            categoryLabel={categoryLabel}
            tagLabels={tagLabels}
          />
        }
        actions={
          <ActionPanel>
            {fields.length > 0 ? (
              <Action.Push
                title="Remplir les champs"
                icon={Icon.TextInput}
                target={
                  <PromptFieldForm
                    prompt={prompt}
                    fields={fields}
                    onSubmitPrompt={async () => {
                      await visitItem(prompt);
                    }}
                  />
                }
              />
            ) : (
              <>
                <Action.Paste
                  title="Coller le prompt"
                  content={prompt.content}
                  onPaste={() => {
                    void visitItem(prompt);
                  }}
                />
                <Action.CopyToClipboard
                  title="Copier le prompt"
                  content={prompt.content}
                  onCopy={() => {
                    void visitItem(prompt);
                  }}
                />
              </>
            )}
            <ActionPanel.Section>
              <Action
                title={
                  isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"
                }
                icon={isFavorite ? Icon.StarDisabled : Icon.Star}
                shortcut={Keyboard.Shortcut.Common.Pin}
                onAction={() => {
                  void onToggleFavorite(prompt.id);
                }}
              />
              <Action
                title="Réinitialiser le classement"
                icon={Icon.ArrowCounterClockwise}
                onAction={() => {
                  void handleResetRanking(prompt);
                }}
              />
            </ActionPanel.Section>
          </ActionPanel>
        }
      />
    );
  }

  const hasResults = favorites.length > 0 || others.length > 0;

  return (
    <List
      isLoading={isLoading}
      isShowingDetail
      filtering={false}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Rechercher par titre, mot-clé (::debug), usage ou tag..."
      searchBarAccessory={
        <CatalogFilterDropdown
          config={catalog?.config ?? null}
          value={filterValue}
          onChange={setFilterValue}
        />
      }
      throttle
    >
      {errorMessage ? (
        <List.EmptyView
          icon={Icon.ExclamationMark}
          title="Erreur de chargement du catalogue"
          description={errorMessage}
        />
      ) : !hasResults && !isLoading ? (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title="Aucun prompt trouvé"
          description="Essaie un autre mot-clé, filtre ou tag."
        />
      ) : favorites.length > 0 ? (
        <>
          <List.Section title="Favoris" subtitle={String(favorites.length)}>
            {favorites.map(renderPromptItem)}
          </List.Section>
          {others.length > 0 ? (
            <List.Section title="Prompts" subtitle={String(others.length)}>
              {others.map(renderPromptItem)}
            </List.Section>
          ) : null}
        </>
      ) : (
        others.map(renderPromptItem)
      )}
    </List>
  );
}
