<script setup lang="ts">
import { ref } from "vue";
import type { FacetCounts } from "~/application/catalog-engine";
import type { CatalogCategory, CatalogTag } from "~/utils/catalog";

const props = defineProps<{
  categories: readonly CatalogCategory[];
  tags: readonly CatalogTag[];
  facetCounts: FacetCounts;
  query: string;
  selectedCategoryId: string | null;
  selectedTagIds: readonly string[];
  matchedCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
  favoritesOnly?: boolean;
  favoriteCount?: number;
  hasFrecency?: boolean;
}>();

const emit = defineEmits<{
  "update:query": [value: string];
  "update:selectedCategoryId": [value: string | null];
  toggleTag: [tagId: string];
  toggleFavoritesOnly: [];
  reset: [];
  resetRanking: [];
}>();

const searchInputRef = ref<HTMLInputElement | null>(null);

function handleQueryInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  emit("update:query", target.value);
}

function selectCategory(categoryId: string | null): void {
  if (categoryId !== null && props.selectedCategoryId === categoryId) {
    emit("update:selectedCategoryId", null);
    return;
  }
  emit("update:selectedCategoryId", categoryId);
}

function focusSearch(): void {
  searchInputRef.value?.focus();
  searchInputRef.value?.select();
}

function blurSearch(): void {
  searchInputRef.value?.blur();
}

function isSearchFocused(): boolean {
  return (
    import.meta.client &&
    searchInputRef.value !== null &&
    document.activeElement === searchInputRef.value
  );
}

defineExpose({
  focusSearch,
  blurSearch,
  isSearchFocused,
});
</script>

<template>
  <section
    class="rounded-xl border border-(--border-subtle) bg-(--bg-surface) p-4 sm:p-5"
    aria-label="Recherche et filtres"
  >
    <div class="relative flex items-center">
      <label class="sr-only" for="catalog-search-input">
        Rechercher un Prompt
      </label>
      <svg
        class="pointer-events-none absolute left-3.5 h-4 w-4 text-(--ink-muted)"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        id="catalog-search-input"
        ref="searchInputRef"
        type="search"
        class="w-full rounded-lg border border-(--border-strong) bg-(--bg-page) py-2.5 pl-10 pr-24 text-sm text-(--ink-primary) placeholder:text-(--ink-muted) focus:border-(--accent)"
        :value="query"
        placeholder="Rechercher un Prompt (titre, Usage note, Context tag : root-cause, handoff…)"
        autocomplete="off"
        spellcheck="false"
        @input="handleQueryInput"
      />
      <button
        v-if="query.length > 0"
        type="button"
        class="absolute right-2.5 rounded-md border border-(--border-subtle) bg-(--bg-surface) px-2 py-1 text-xs font-medium text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary) cursor-pointer"
        aria-label="Effacer la recherche"
        @click="emit('update:query', '')"
      >
        Effacer
      </button>
      <div
        v-else
        class="pointer-events-none absolute right-2.5 hidden items-center gap-1 sm:flex"
        aria-hidden="true"
      >
        <kbd
          class="rounded border border-(--border-subtle) bg-(--bg-surface) px-1.5 py-0.5 text-[11px] font-medium text-(--ink-muted)"
        >
          /
        </kbd>
        <kbd
          class="rounded border border-(--border-subtle) bg-(--bg-surface) px-1.5 py-0.5 text-[11px] font-medium text-(--ink-muted)"
        >
          ⌘K
        </kbd>
      </div>
    </div>

    <div class="mt-4 space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
          :class="
            favoritesOnly
              ? 'border-amber-500 bg-amber-500 text-white'
              : 'border-(--border-subtle) bg-(--bg-page) text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary)'
          "
          :aria-pressed="Boolean(favoritesOnly)"
          @click="emit('toggleFavoritesOnly')"
        >
          <svg
            class="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            :fill="favoritesOnly ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polygon
              points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
            />
          </svg>
          <span>Favoris</span>
          <span
            v-if="favoriteCount && favoriteCount > 0"
            class="rounded px-1 py-0.2 font-mono text-[11px]"
            :class="
              favoritesOnly
                ? 'bg-white/20 text-white'
                : 'bg-(--bg-subtle) text-(--ink-muted)'
            "
          >
            {{ favoriteCount }}
          </span>
        </button>
      </div>

      <div role="group" aria-label="Filtrer par Category">
        <span class="block text-xs font-semibold text-(--ink-muted)">
          Category
        </span>
        <div class="mt-1.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
            :class="
              selectedCategoryId === null
                ? 'border-(--accent) bg-(--accent) text-white'
                : 'border-(--border-subtle) bg-(--bg-page) text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary)'
            "
            :aria-pressed="selectedCategoryId === null"
            @click="selectCategory(null)"
          >
            <span>Toutes</span>
          </button>

          <button
            v-for="category in categories"
            :key="category.id"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
            :class="
              selectedCategoryId === category.id
                ? 'border-(--accent) bg-(--accent) text-white'
                : 'border-(--border-subtle) bg-(--bg-page) text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary)'
            "
            :aria-pressed="selectedCategoryId === category.id"
            :data-category="category.id"
            @click="selectCategory(category.id)"
          >
            <span>{{ category.label }}</span>
            <span
              class="rounded px-1 py-0.2 font-mono text-[11px]"
              :class="
                selectedCategoryId === category.id
                  ? 'bg-white/20 text-white'
                  : 'bg-(--bg-subtle) text-(--ink-muted)'
              "
            >
              {{ facetCounts.categories[category.id] ?? 0 }}
            </span>
          </button>
        </div>
      </div>

      <div role="group" aria-label="Filtrer par Tag">
        <span class="block text-xs font-semibold text-(--ink-muted)">
          Tag
        </span>
        <div class="mt-1.5 flex flex-wrap gap-1.5">
          <button
            v-for="tag in tags"
            :key="tag.id"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
            :class="
              selectedTagIds.includes(tag.id)
                ? 'border-(--accent) bg-(--accent) text-white'
                : 'border-(--border-subtle) bg-(--bg-page) text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary)'
            "
            :aria-pressed="selectedTagIds.includes(tag.id)"
            :data-tag="tag.id"
            @click="emit('toggleTag', tag.id)"
          >
            <span>{{ tag.label }}</span>
            <span
              class="rounded px-1 py-0.2 font-mono text-[11px]"
              :class="
                selectedTagIds.includes(tag.id)
                  ? 'bg-white/20 text-white'
                  : 'bg-(--bg-subtle) text-(--ink-muted)'
              "
            >
              {{ facetCounts.tags[tag.id] ?? 0 }}
            </span>
          </button>
        </div>
      </div>
    </div>

    <div
      class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-(--border-subtle) pt-3"
    >
      <p class="text-xs text-(--ink-secondary)" aria-live="polite">
        <template v-if="hasActiveFilters">
          <strong class="font-semibold text-(--ink-primary)">{{
            matchedCount
          }}</strong>
          {{ matchedCount > 1 ? "Prompts" : "Prompt" }} sur {{ totalCount }}
        </template>
        <template v-else>
          <strong class="font-semibold text-(--ink-primary)">{{
            totalCount
          }}</strong>
          {{ totalCount > 1 ? "Prompts" : "Prompt" }}
        </template>
      </p>

      <div class="flex items-center gap-3">
        <p class="hidden text-xs text-(--ink-muted) md:block">
          <kbd class="rounded border border-(--border-subtle) px-1 py-0.5 text-[11px]">↑</kbd>
          <kbd class="ml-0.5 rounded border border-(--border-subtle) px-1 py-0.5 text-[11px]">↓</kbd>
          naviguer
          <kbd class="ml-2 rounded border border-(--border-subtle) px-1 py-0.5 text-[11px]">↵</kbd>
          copier ou remplir
        </p>

        <button
          v-if="hasFrecency"
          type="button"
          class="rounded-md border border-(--border-subtle) bg-(--bg-page) px-2.5 py-1 text-xs font-medium text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary) cursor-pointer"
          @click="emit('resetRanking')"
        >
          Réinitialiser le classement
        </button>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="rounded-md border border-(--border-subtle) bg-(--bg-page) px-2.5 py-1 text-xs font-medium text-(--ink-secondary) hover:border-(--border-strong) hover:text-(--ink-primary) cursor-pointer"
          @click="emit('reset')"
        >
          Réinitialiser les filtres
        </button>
      </div>
    </div>
  </section>
</template>
