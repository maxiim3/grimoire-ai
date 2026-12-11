<script setup lang="ts">
import { computed, ref } from "vue";
import {
  createDefaultFilters,
  filterPrompts,
  hasActiveFilters,
  type CatalogFilterState,
} from "~/utils/search";

const { data: catalog } = await useCatalog();

const filters = ref<CatalogFilterState>(createDefaultFilters());

const filteredPrompts = computed(() =>
  filterPrompts(catalog.value?.prompts ?? [], filters.value),
);

const isFiltered = computed(() => hasActiveFilters(filters.value));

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
        <div v-if="catalog" class="site-stats" aria-label="Volume du catalogue">
          <span class="stat-chip"> {{ catalog.prompts.length }} Prompts </span>
          <span class="stat-chip">
            {{ catalog.categories.length }} Categories
          </span>
        </div>
      </div>
    </header>

    <main class="catalog-main">
      <template v-if="catalog && catalog.prompts.length > 0">
        <CatalogFilters
          :categories="catalog.categories"
          :tags="catalog.tags"
          :query="filters.query"
          :selected-category-id="filters.categoryId"
          :selected-tag-ids="filters.tagIds"
          :matched-count="filteredPrompts.length"
          :total-count="catalog.prompts.length"
          :has-active-filters="isFiltered"
          @update:query="setQuery"
          @update:selected-category-id="setCategoryId"
          @toggle-tag="toggleTag"
          @reset="resetFilters"
        />

        <section
          v-if="filteredPrompts.length > 0"
          class="prompt-grid"
          aria-label="Catalogue de Prompts"
        >
          <PromptCard
            v-for="prompt in filteredPrompts"
            :key="prompt.id"
            :prompt="prompt"
          />
        </section>

        <section
          v-else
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
