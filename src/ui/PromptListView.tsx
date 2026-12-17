import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  launchCommand,
  LaunchType,
  List,
  showToast,
  Toast,
} from "@raycast/api";
import { useFrecencySorting } from "@raycast/utils";
import { useMemo, useState } from "react";
import { getPromptFields } from "../application/render-prompt";
import { searchPrompts } from "../application/search-prompts";
import { Catalog, CategoryId, Prompt, TagId } from "../domain/catalog";
import { partitionPromptsByFavorites } from "../domain/favorites";
import {
  ALL_CATALOG_FILTER,
  CatalogFilter,
  toPromptSearchCriteria,
} from "./catalog-filter";
import { CatalogFilterDropdown } from "./CatalogFilterDropdown";
import { groupPromptsByCategory } from "./prompt-presentation";
import { PromptDetail } from "./PromptDetail";
import { PromptFieldForm } from "./PromptFieldForm";
import { getCategoryVisual } from "./sdlc-theme";

interface PromptListViewProps {
  readonly catalog: Catalog | null;
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
  readonly favoriteIds: readonly string[];
  readonly onToggleFavorite: (promptId: string) => Promise<void>;
}

export function PromptListView({
  catalog,
  isLoading,
  errorMessage,
  favoriteIds,
  onToggleFavorite,
}: PromptListViewProps) {
  const [searchText, setSearchText] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>(ALL_CATALOG_FILTER);

  const categoryLabels = useMemo(() => {
    const map = new Map<CategoryId, string>();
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
    const criteria = toPromptSearchCriteria(searchText, filter);
    return searchPrompts(sortedPrompts, criteria, {
      categoryLabels,
      tagLabels,
    });
  }, [catalog, sortedPrompts, searchText, filter, categoryLabels, tagLabels]);

  const { favorites, others } = useMemo(
    () => partitionPromptsByFavorites(filteredPrompts, favoriteIds),
    [filteredPrompts, favoriteIds],
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const isSearching = searchText.trim().length > 0;

  const groupedOthers = useMemo(
    () =>
      catalog && !isSearching
        ? groupPromptsByCategory(others, catalog.config.categories)
        : [],
    [catalog, isSearching, others],
  );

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
    const categoryVisual = getCategoryVisual(prompt.category);
    const fields = getPromptFields(prompt);

    const accessories: List.Item.Accessory[] = [];
    if (fields.length > 0) {
      accessories.push({
        icon: { source: Icon.TextInput, tintColor: Color.Orange },
        tooltip:
          fields.length === 1
            ? "1 champ à remplir"
            : `${fields.length} champs à remplir`,
      });
    }

    return (
      <List.Item
        key={prompt.id}
        icon={
          isFavorite
            ? { source: Icon.Star, tintColor: Color.Yellow }
            : { source: categoryVisual.icon, tintColor: categoryVisual.color }
        }
        title={prompt.title}
        accessories={accessories}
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
              <>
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
                <Action.CopyToClipboard
                  title="Copier le prompt brut"
                  content={prompt.content}
                  shortcut={Keyboard.Shortcut.Common.Copy}
                  onCopy={() => {
                    void visitItem(prompt);
                  }}
                />
              </>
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
            <ActionPanel.Section>
              <Action
                title="Lancer la Webapp"
                icon={Icon.Globe}
                shortcut={{ modifiers: ["cmd", "shift"], key: "w" }}
                onAction={() => {
                  void launchCommand({
                    name: "launch-webapp",
                    type: LaunchType.UserInitiated,
                  });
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
      searchBarPlaceholder="Rechercher par usage, phase SDLC, contexte (bug, pr, archi, ci)..."
      searchBarAccessory={
        <CatalogFilterDropdown
          config={catalog?.config ?? null}
          value={filter}
          onChange={setFilter}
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
          description="Essaie un autre contexte, phase SDLC ou tag."
        />
      ) : isSearching ? (
        <>
          {favorites.length > 0 ? (
            <List.Section title="Favoris" subtitle={String(favorites.length)}>
              {favorites.map(renderPromptItem)}
            </List.Section>
          ) : null}
          {others.length > 0 ? (
            <List.Section title="Résultats" subtitle={String(others.length)}>
              {others.map(renderPromptItem)}
            </List.Section>
          ) : null}
        </>
      ) : (
        <>
          {favorites.length > 0 ? (
            <List.Section title="Favoris" subtitle={String(favorites.length)}>
              {favorites.map(renderPromptItem)}
            </List.Section>
          ) : null}
          {groupedOthers.map(({ category, prompts }) => (
            <List.Section
              key={category.id}
              title={category.label}
              subtitle={String(prompts.length)}
            >
              {prompts.map(renderPromptItem)}
            </List.Section>
          ))}
        </>
      )}
    </List>
  );
}
