<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { CatalogCategory, CatalogTag } from "~/utils/catalog";
import { shouldFocusSearchOnKeydown } from "~/utils/search";

const props = defineProps<{
  categories: readonly CatalogCategory[];
  tags: readonly CatalogTag[];
  query: string;
  selectedCategoryId: string | null;
  selectedTagIds: readonly string[];
  matchedCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
}>();

const emit = defineEmits<{
  "update:query": [value: string];
  "update:selectedCategoryId": [value: string | null];
  toggleTag: [tagId: string];
  reset: [];
}>();

const searchInputRef = ref<HTMLInputElement | null>(null);

function handleQueryInput(event: Event) {
  const target = event.target as HTMLInputElement;
  emit("update:query", target.value);
}

function handleQueryKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    if (props.query.length > 0) {
      emit("update:query", "");
    } else {
      searchInputRef.value?.blur();
    }
  }
}

function selectCategory(categoryId: string | null) {
  if (categoryId !== null && props.selectedCategoryId === categoryId) {
    emit("update:selectedCategoryId", null);
    return;
  }
  emit("update:selectedCategoryId", categoryId);
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (
    shouldFocusSearchOnKeydown({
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
    })
  ) {
    event.preventDefault();
    searchInputRef.value?.focus();
    searchInputRef.value?.select();
  }
}

onMounted(() => {
  window.addEventListener("keydown", handleGlobalKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleGlobalKeydown);
});
</script>

<template>
  <section class="catalog-controls" aria-label="Recherche et filtres">
    <div class="search-bar">
      <label class="sr-only" for="catalog-search-input">
        Rechercher un Prompt
      </label>
      <input
        id="catalog-search-input"
        ref="searchInputRef"
        type="search"
        class="search-bar__input"
        :value="query"
        placeholder="Rechercher un Prompt (titre, Usage note, contenu, Context tag : root-cause, handoff…)"
        autocomplete="off"
        spellcheck="false"
        @input="handleQueryInput"
        @keydown="handleQueryKeydown"
      />
      <button
        v-if="query.length > 0"
        type="button"
        class="search-bar__clear"
        aria-label="Effacer la recherche"
        @click="emit('update:query', '')"
      >
        Effacer
      </button>
      <kbd
        v-else
        class="search-bar__shortcut"
        title="Appuyez sur / pour rechercher"
        aria-hidden="true"
      >
        /
      </kbd>
    </div>

    <div class="filter-groups">
      <div class="filter-group" role="group" aria-label="Filtrer par Category">
        <span class="filter-group__label">Category</span>
        <div class="filter-pills">
          <button
            type="button"
            class="filter-pill"
            :class="{ 'is-active': selectedCategoryId === null }"
            :aria-pressed="selectedCategoryId === null"
            @click="selectCategory(null)"
          >
            Toutes
          </button>
          <button
            v-for="category in categories"
            :key="category.id"
            type="button"
            class="filter-pill"
            :class="{ 'is-active': selectedCategoryId === category.id }"
            :aria-pressed="selectedCategoryId === category.id"
            :data-category="category.id"
            @click="selectCategory(category.id)"
          >
            {{ category.label }}
          </button>
        </div>
      </div>

      <div class="filter-group" role="group" aria-label="Filtrer par Tag">
        <span class="filter-group__label">Tag</span>
        <div class="filter-pills">
          <button
            v-for="tag in tags"
            :key="tag.id"
            type="button"
            class="filter-pill filter-pill--tag"
            :class="{ 'is-active': selectedTagIds.includes(tag.id) }"
            :aria-pressed="selectedTagIds.includes(tag.id)"
            :data-tag="tag.id"
            @click="emit('toggleTag', tag.id)"
          >
            {{ tag.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="results-bar">
      <p class="results-bar__count" aria-live="polite">
        <template v-if="hasActiveFilters">
          <strong>{{ matchedCount }}</strong>
          {{ matchedCount > 1 ? "Prompts" : "Prompt" }} sur {{ totalCount }}
        </template>
        <template v-else>
          <strong>{{ totalCount }}</strong>
          {{ totalCount > 1 ? "Prompts" : "Prompt" }}
        </template>
      </p>

      <button
        v-if="hasActiveFilters"
        type="button"
        class="reset-button"
        @click="emit('reset')"
      >
        Réinitialiser les filtres
      </button>
    </div>
  </section>
</template>
