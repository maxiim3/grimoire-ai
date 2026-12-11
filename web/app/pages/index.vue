<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DEFAULT_PAGE_LIMIT,
  type PromptSummaryView,
} from "~/application/catalog-engine";
import { parseCatalogUrl, serializeCatalogUrl } from "~/domain/url-codec";
import {
  createDefaultFilters,
  hasActiveFilters,
  type CatalogFilterState,
} from "~/utils/search";

const route = useRoute();
const engine = useCatalogEngine();

const initialUrlState = parseCatalogUrl(route.fullPath);
const filters = ref<CatalogFilterState>({
  query: initialUrlState.query,
  categoryId: initialUrlState.categoryId,
  tagIds: [...initialUrlState.tagIds],
});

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
const nextCursor = ref<string | null>(initialPage.value?.nextCursor ?? null);
const categories = computed(() => initialPage.value?.categories ?? []);
const tags = computed(() => initialPage.value?.tags ?? []);
const isFiltered = computed(() => hasActiveFilters(filters.value));
const isLoadingMore = ref(false);

let querySequence = 0;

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
    limit: DEFAULT_PAGE_LIMIT,
  });

  if (seq !== querySequence) {
    return;
  }

  items.value = page.items;
  matchedTotal.value = page.total;
  totalCatalogCount.value = page.totalCatalogCount;
  nextCursor.value = page.nextCursor;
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
      cursor: nextCursor.value,
      limit: DEFAULT_PAGE_LIMIT,
    });
    if (seq !== querySequence) {
      return;
    }
    items.value = [...items.value, ...page.items];
    matchedTotal.value = page.total;
    nextCursor.value = page.nextCursor;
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

function setQuery(query: string) {
  filters.value = { ...filters.value, query };
}

function setCategoryId(categoryId: string | null) {
  filters.value = { ...filters.value, categoryId };
}

function toggleTag(tagId: string) {
  const exists = filters.value.tagIds.includes(tagId);
  const nextTagIds = exists
    ? filters.value.tagIds.filter((id) => id !== tagId)
    : [...filters.value.tagIds, tagId];
  filters.value = { ...filters.value, tagIds: nextTagIds };
}

function resetFilters() {
  filters.value = createDefaultFilters();
}
</script>

<template>
  <div class="page-shell">
    <header class="site-header">
      <div class="site-header__inner">
        <div class="site-header__brand">
          <h1 class="site-title">Grimoire</h1>
          <p class="site-subtitle">
            Catalogue de <strong>Prompts</strong> éprouvés pour agents IA,
            organisés par <strong>Category</strong> et prêts à copier en un
            clic.
          </p>
        </div>
        <div
          v-if="totalCatalogCount > 0"
          class="site-stats"
          aria-label="Volume du catalogue"
        >
          <span class="stat-chip"> {{ totalCatalogCount }} Prompts </span>
          <span class="stat-chip"> {{ categories.length }} Categories </span>
        </div>
      </div>
    </header>

    <main class="catalog-main">
      <template v-if="totalCatalogCount > 0">
        <CatalogFilters
          :categories="categories"
          :tags="tags"
          :query="filters.query"
          :selected-category-id="filters.categoryId"
          :selected-tag-ids="filters.tagIds"
          :matched-count="matchedTotal"
          :total-count="totalCatalogCount"
          :has-active-filters="isFiltered"
          @update:query="setQuery"
          @update:selected-category-id="setCategoryId"
          @toggle-tag="toggleTag"
          @reset="resetFilters"
        />

        <section
          v-if="items.length > 0"
          class="prompt-grid"
          aria-label="Catalogue de Prompts"
        >
          <PromptCard
            v-for="prompt in items"
            :key="prompt.id"
            :prompt="prompt"
          />
        </section>

        <div
          v-if="nextCursor !== null"
          class="catalog-pagination"
          style="margin-top: 1.5rem; text-align: center"
        >
          <button
            type="button"
            class="reset-button reset-button--primary"
            :disabled="isLoadingMore"
            @click="loadMore"
          >
            {{
              isLoadingMore
                ? "Chargement…"
                : `Afficher plus (${items.length} / ${matchedTotal})`
            }}
          </button>
        </div>

        <section
          v-else-if="items.length === 0"
          class="empty-state empty-state--filtered"
          aria-live="polite"
        >
          <p class="empty-state__title">
            Aucun Prompt ne correspond aux filtres actifs.
          </p>
          <p class="empty-state__hint">
            Essayez un autre terme de recherche ou réinitialisez les filtres
            <strong>Category</strong> et <strong>Tag</strong>.
          </p>
          <button
            type="button"
            class="reset-button reset-button--primary"
            @click="resetFilters"
          >
            Réinitialiser les filtres
          </button>
        </section>
      </template>

      <p v-else class="empty-state">
        Aucun Prompt disponible dans le catalogue.
      </p>
    </main>
  </div>
</template>
