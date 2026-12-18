<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import {
  DEFAULT_PAGE_LIMIT,
  preparePromptCopy,
  type FacetCounts,
  type PromptSummaryView,
} from "~/application/catalog-engine";
import { parseCatalogUrl, serializeCatalogUrl } from "~/domain/url-codec";
import { createBrowserClipboardAdapter } from "~/infrastructure/clipboard-adapter";
import {
  clampSelectedIndex,
  resolveCatalogKeyAction,
  resolvePromptActivation,
} from "~/utils/keyboard-nav";
import {
  createDefaultFilters,
  hasActiveFilters,
  type CatalogFilterState,
} from "~/utils/search";

const COPY_FEEDBACK_MS = 1800;

const route = useRoute();
const engine = useCatalogEngine();
const clipboard = createBrowserClipboardAdapter();
const {
  favoriteIds,
  frecency,
  hasFrecency,
  hydrate: hydratePersonalState,
  isFavorite,
  toggleFavorite,
  recordCopy,
  resetRanking,
} = usePersonalState();

const initialUrlState = parseCatalogUrl(route.fullPath);
const filters = ref<CatalogFilterState>({
  query: initialUrlState.query,
  categoryId: initialUrlState.categoryId,
  tagIds: [...initialUrlState.tagIds],
});
const favoritesOnly = ref(false);
const urlFieldPrefills = ref<Readonly<Record<string, string>>>(
  initialUrlState.fields,
);

const { data: initialPage } = await useCatalog({
  query: filters.value.query,
  categoryId: filters.value.categoryId,
  tagIds: filters.value.tagIds,
  limit: DEFAULT_PAGE_LIMIT,
});

const items = ref<readonly PromptSummaryView[]>(initialPage.value?.items ?? []);
const matchedTotal = ref<number>(initialPage.value?.total ?? 0);
const totalCatalogCount = ref<number>(
  initialPage.value?.totalCatalogCount ?? 0,
);
const knownFavoriteCount = ref<number>(
  initialPage.value?.knownFavoriteCount ?? 0,
);
const facetCounts = ref<FacetCounts>(
  initialPage.value?.facetCounts ?? { categories: {}, tags: {} },
);
const nextCursor = ref<string | null>(initialPage.value?.nextCursor ?? null);
const categories = computed(() => initialPage.value?.categories ?? []);
const tags = computed(() => initialPage.value?.tags ?? []);
const isFiltered = computed(
  () => hasActiveFilters(filters.value) || favoritesOnly.value,
);
const isLoadingMore = ref(false);

const filtersRef = ref<{
  focusSearch: () => void;
  blurSearch: () => void;
  isSearchFocused: () => boolean;
} | null>(null);
const gridRef = ref<HTMLElement | null>(null);

const selectedIndex = ref<number>(-1);
const drawerPrompt = ref<PromptSummaryView | null>(null);
const copiedPromptId = ref<string | null>(null);
const liveAnnouncement = ref<string>("");

let querySequence = 0;
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

function clearCopyTimer(): void {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = undefined;
  }
}

function markPromptCopied(promptId: string, promptTitle?: string): void {
  copiedPromptId.value = promptId;
  liveAnnouncement.value = promptTitle
    ? `Prompt « ${promptTitle} » copié dans le presse-papiers.`
    : "Prompt copié dans le presse-papiers.";
  clearCopyTimer();
  copyResetTimer = setTimeout(() => {
    copiedPromptId.value = null;
  }, COPY_FEEDBACK_MS);
}

async function copyPromptDirectly(prompt: PromptSummaryView): Promise<void> {
  try {
    const doc = await engine.getPrompt(prompt.id);
    if (!doc) {
      liveAnnouncement.value = "Impossible de charger ce Prompt pour la copie.";
      return;
    }
    const prepared = preparePromptCopy(doc);
    const result = await clipboard.writeText(prepared.text);
    if (result.ok) {
      recordCopy(prompt.id);
      markPromptCopied(prompt.id, prompt.title);
    } else {
      liveAnnouncement.value = result.error ?? "Échec de la copie.";
    }
  } catch (error) {
    liveAnnouncement.value =
      error instanceof Error ? error.message : "Échec de la copie.";
  }
}

function openFieldDrawer(prompt: PromptSummaryView): void {
  drawerPrompt.value = prompt;
}

function closeFieldDrawer(): void {
  drawerPrompt.value = null;
}

function handleDrawerCopied(promptId: string): void {
  const prompt = items.value.find((item) => item.id === promptId);
  markPromptCopied(promptId, prompt?.title);
}

function handleCardSelect(promptId: string): void {
  const idx = items.value.findIndex((item) => item.id === promptId);
  if (idx !== -1) {
    selectedIndex.value = idx;
  }
}

function scrollSelectedCardIntoView(index: number): void {
  if (!import.meta.client || index < 0) {
    return;
  }
  const targetPrompt = items.value[index];
  if (!targetPrompt || !gridRef.value) {
    return;
  }
  const card = gridRef.value.querySelector<HTMLElement>(
    `[data-prompt-id="${targetPrompt.id}"]`,
  );
  card?.scrollIntoView({ block: "nearest" });
}

function syncUrl(state: CatalogFilterState): void {
  if (!import.meta.client) {
    return;
  }
  const serialized = serializeCatalogUrl({
    query: state.query,
    categoryId: state.categoryId,
    tagIds: state.tagIds,
  });
  const nextUrl = `${window.location.pathname}${serialized.search}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", nextUrl);
}

async function runQuery(): Promise<void> {
  const seq = ++querySequence;
  const page = await engine.query({
    query: filters.value.query,
    categoryId: filters.value.categoryId,
    tagIds: filters.value.tagIds,
    favoriteIds: favoriteIds.value,
    frecency: frecency.value,
    favoritesOnly: favoritesOnly.value,
    limit: DEFAULT_PAGE_LIMIT,
  });

  if (seq !== querySequence) {
    return;
  }

  items.value = page.items;
  matchedTotal.value = page.total;
  totalCatalogCount.value = page.totalCatalogCount;
  knownFavoriteCount.value = page.knownFavoriteCount;
  facetCounts.value = page.facetCounts;
  nextCursor.value = page.nextCursor;
  selectedIndex.value = clampSelectedIndex(
    selectedIndex.value,
    page.items.length,
  );
}

async function loadMore(): Promise<void> {
  if (!nextCursor.value || isLoadingMore.value) {
    return;
  }
  isLoadingMore.value = true;
  try {
    const seq = querySequence;
    const page = await engine.query({
      query: filters.value.query,
      categoryId: filters.value.categoryId,
      tagIds: filters.value.tagIds,
      favoriteIds: favoriteIds.value,
      frecency: frecency.value,
      favoritesOnly: favoritesOnly.value,
      cursor: nextCursor.value,
      limit: DEFAULT_PAGE_LIMIT,
    });
    if (seq !== querySequence) {
      return;
    }
    items.value = [...items.value, ...page.items];
    matchedTotal.value = page.total;
    knownFavoriteCount.value = page.knownFavoriteCount;
    facetCounts.value = page.facetCounts;
    nextCursor.value = page.nextCursor;
    liveAnnouncement.value = `${items.value.length} Prompts affichés sur ${matchedTotal.value}.`;
  } finally {
    isLoadingMore.value = false;
  }
}

watch(
  filters,
  (nextFilters) => {
    syncUrl(nextFilters);
    void runQuery();
  },
  { deep: false },
);

watch([favoriteIds, frecency, favoritesOnly], () => {
  void runQuery();
});

function setQuery(query: string): void {
  filters.value = { ...filters.value, query };
}

function setCategoryId(categoryId: string | null): void {
  filters.value = { ...filters.value, categoryId };
}

function toggleTag(tagId: string): void {
  const exists = filters.value.tagIds.includes(tagId);
  const nextTagIds = exists
    ? filters.value.tagIds.filter((id) => id !== tagId)
    : [...filters.value.tagIds, tagId];
  filters.value = { ...filters.value, tagIds: nextTagIds };
}

function toggleFavoritesOnly(): void {
  favoritesOnly.value = !favoritesOnly.value;
}

function handleToggleFavorite(promptId: string): void {
  const wasFavorite = isFavorite(promptId);
  toggleFavorite(promptId);
  liveAnnouncement.value = wasFavorite
    ? "Prompt retiré des favoris."
    : "Prompt ajouté aux favoris.";
}

function handleResetRanking(): void {
  resetRanking();
  liveAnnouncement.value = "Classement réinitialisé.";
}

function resetFilters(): void {
  filters.value = createDefaultFilters();
  favoritesOnly.value = false;
  selectedIndex.value = -1;
}

function handleGlobalKeydown(event: KeyboardEvent): void {
  const action = resolveCatalogKeyAction(
    {
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      defaultPrevented: event.defaultPrevented,
      target:
        event.target instanceof Element
          ? {
              tagName: event.target.tagName,
              isContentEditable:
                event.target instanceof HTMLElement
                  ? event.target.isContentEditable
                  : false,
              closest: (selector: string) =>
                event.target instanceof Element
                  ? event.target.closest(selector)
                  : null,
            }
          : null,
    },
    {
      itemCount: items.value.length,
      selectedIndex: selectedIndex.value,
      isDrawerOpen: drawerPrompt.value !== null,
      query: filters.value.query,
      isSearchFocused: filtersRef.value?.isSearchFocused() ?? false,
    },
  );

  switch (action.type) {
    case "focus-search":
      event.preventDefault();
      filtersRef.value?.focusSearch();
      break;
    case "close-drawer":
      event.preventDefault();
      closeFieldDrawer();
      break;
    case "clear-query":
      event.preventDefault();
      setQuery("");
      break;
    case "blur-search":
      event.preventDefault();
      filtersRef.value?.blurSearch();
      break;
    case "clear-selection":
      event.preventDefault();
      selectedIndex.value = -1;
      break;
    case "select":
      event.preventDefault();
      selectedIndex.value = action.index;
      void nextTick(() => scrollSelectedCardIntoView(action.index));
      break;
    case "activate-selected": {
      const targetPrompt = items.value[action.index];
      if (!targetPrompt) {
        break;
      }
      event.preventDefault();
      if (resolvePromptActivation(targetPrompt) === "open-drawer") {
        openFieldDrawer(targetPrompt);
      } else {
        void copyPromptDirectly(targetPrompt);
      }
      break;
    }
    case "none":
      break;
  }
}

onMounted(() => {
  hydratePersonalState();
  if (typeof window !== "undefined") {
    const clientUrlState = parseCatalogUrl({
      search: window.location.search,
      hash: window.location.hash,
    });
    if (Object.keys(clientUrlState.fields).length > 0) {
      urlFieldPrefills.value = clientUrlState.fields;
    }
    if (
      clientUrlState.query !== filters.value.query ||
      clientUrlState.categoryId !== filters.value.categoryId ||
      clientUrlState.tagIds.join(",") !== filters.value.tagIds.join(",")
    ) {
      filters.value = {
        query: clientUrlState.query,
        categoryId: clientUrlState.categoryId,
        tagIds: [...clientUrlState.tagIds],
      };
    }
    window.addEventListener("keydown", handleGlobalKeydown);
  }
});

onBeforeUnmount(() => {
  clearCopyTimer();
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
});
</script>

<template>
  <div class="min-h-screen bg-(--bg-page) text-(--ink-primary)">
    <a
      href="#catalog-main"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-(--accent) focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
    >
      Aller au catalogue
    </a>

    <header class="border-b border-(--border-subtle) bg-(--bg-surface)">
      <div
        class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6"
      >
        <div class="max-w-2xl">
          <h1
            class="text-2xl font-bold tracking-tight text-(--ink-primary) sm:text-3xl"
          >
            Grimoire
          </h1>
          <p class="mt-1 text-sm text-(--ink-secondary)">
            Catalogue de
            <strong class="font-semibold text-(--ink-primary)">Prompts</strong>
            éprouvés pour agents IA, classés par
            <strong class="font-semibold text-(--ink-primary)">Category</strong>
            et prêts à copier au clavier.
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <div
            v-if="totalCatalogCount > 0"
            class="hidden items-center gap-2 sm:flex"
            aria-label="Volume du catalogue"
          >
            <span
              class="rounded-md border border-(--border-subtle) bg-(--bg-subtle) px-2.5 py-1 font-mono text-xs font-medium text-(--ink-secondary)"
            >
              {{ totalCatalogCount }} Prompts
            </span>
            <span
              class="rounded-md border border-(--border-subtle) bg-(--bg-subtle) px-2.5 py-1 font-mono text-xs font-medium text-(--ink-secondary)"
            >
              {{ categories.length }} Categories
            </span>
          </div>

          <SkillsNavLink />
          <ThemeToggle />
        </div>
      </div>
    </header>

    <main id="catalog-main" class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div class="sr-only" aria-live="polite" role="status">
        {{ liveAnnouncement }}
      </div>

      <template v-if="totalCatalogCount > 0">
        <CatalogFilters
          ref="filtersRef"
          :categories="categories"
          :tags="tags"
          :facet-counts="facetCounts"
          :query="filters.query"
          :selected-category-id="filters.categoryId"
          :selected-tag-ids="filters.tagIds"
          :matched-count="matchedTotal"
          :total-count="totalCatalogCount"
          :has-active-filters="isFiltered"
          :favorites-only="favoritesOnly"
          :favorite-count="knownFavoriteCount"
          :has-frecency="hasFrecency"
          @update:query="setQuery"
          @update:selected-category-id="setCategoryId"
          @toggle-tag="toggleTag"
          @toggle-favorites-only="toggleFavoritesOnly"
          @reset="resetFilters"
          @reset-ranking="handleResetRanking"
        />

        <section
          v-if="items.length > 0"
          ref="gridRef"
          class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2"
          aria-label="Catalogue de Prompts"
        >
          <PromptCard
            v-for="(prompt, index) in items"
            :key="prompt.id"
            :prompt="prompt"
            :is-selected="index === selectedIndex"
            :is-copied="copiedPromptId === prompt.id"
            :is-favorite="isFavorite(prompt.id)"
            @select="handleCardSelect"
            @copy="copyPromptDirectly"
            @open-fields="openFieldDrawer"
            @toggle-favorite="handleToggleFavorite"
          />
        </section>

        <div v-if="nextCursor !== null" class="mt-8 flex justify-center">
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-(--border-strong) bg-(--bg-surface) px-5 py-2.5 text-sm font-semibold text-(--ink-primary) transition-colors hover:border-(--accent) hover:text-(--accent-ink) disabled:opacity-60 cursor-pointer"
            :disabled="isLoadingMore"
            @click="loadMore"
          >
            {{
              isLoadingMore
                ? "Chargement…"
                : `Charger plus (${items.length} / ${matchedTotal})`
            }}
          </button>
        </div>

        <section
          v-else-if="items.length === 0"
          class="mt-8 rounded-xl border border-(--border-subtle) bg-(--bg-surface) px-6 py-10 text-center"
          aria-live="polite"
        >
          <p class="text-base font-semibold text-(--ink-primary)">
            Aucun Prompt ne correspond aux filtres actifs.
          </p>
          <p class="mt-1.5 text-sm text-(--ink-secondary)">
            Essayez un autre terme de recherche ou réinitialisez les filtres
            <strong class="font-semibold">Category</strong> et
            <strong class="font-semibold">Tag</strong>.
          </p>
          <button
            type="button"
            class="mt-4 inline-flex items-center rounded-lg bg-(--accent) px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-(--accent-hover) cursor-pointer"
            @click="resetFilters"
          >
            Réinitialiser les filtres
          </button>
        </section>
      </template>

      <p
        v-else
        class="rounded-xl border border-(--border-subtle) bg-(--bg-surface) px-6 py-10 text-center text-sm text-(--ink-secondary)"
      >
        Aucun Prompt disponible dans le catalogue.
      </p>
    </main>

    <FieldDrawer
      :prompt="drawerPrompt"
      :initial-field-values="urlFieldPrefills"
      @close="closeFieldDrawer"
      @copied="handleDrawerCopied"
    />
  </div>
</template>
