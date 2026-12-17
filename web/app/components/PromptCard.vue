<script setup lang="ts">
import { computed } from "vue";
import type { PromptSummaryView } from "~/application/catalog-engine";
import { getPromptRoute } from "~/utils/catalog";

const props = defineProps<{
  prompt: PromptSummaryView;
  isSelected?: boolean;
  isCopied?: boolean;
  isFavorite?: boolean;
}>();

const emit = defineEmits<{
  select: [promptId: string];
  copy: [prompt: PromptSummaryView];
  openFields: [prompt: PromptSummaryView];
  toggleFavorite: [promptId: string];
}>();

const promptRoute = computed(() => getPromptRoute(props.prompt.id));
const hasFields = computed(() => props.prompt.fields.length > 0);

function onCardClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest("button, a")) {
    return;
  }
  const selection = window.getSelection()?.toString();
  if (selection && selection.length > 0) {
    return;
  }
  emit("select", props.prompt.id);
}
</script>

<template>
  <article
    class="group relative flex flex-col justify-between rounded-xl border bg-(--bg-surface) p-5 transition-colors"
    :class="
      isSelected
        ? 'border-(--accent) ring-2 ring-(--accent)/25'
        : 'border-(--border-subtle) hover:border-(--border-strong)'
    "
    :data-prompt-id="prompt.id"
    :data-selected="isSelected ? 'true' : 'false'"
    @click="onCardClick"
  >
    <div
      v-if="isSelected"
      class="pointer-events-none absolute inset-y-3 left-0 w-1 rounded-r bg-(--accent)"
      aria-hidden="true"
    />

    <div>
      <header class="flex flex-wrap items-center justify-between gap-2">
        <span
          class="inline-flex items-center rounded-md border border-(--accent-border) bg-(--accent-soft) px-2 py-0.5 text-xs font-medium text-(--accent-ink)"
          :data-category="prompt.category.id"
          :title="`Category : ${prompt.category.label}`"
        >
          {{ prompt.category.label }}
        </span>

        <div class="flex flex-wrap items-center gap-1.5">
          <ul
            v-if="prompt.tags.length > 0"
            class="flex flex-wrap items-center gap-1.5"
            aria-label="Tags"
          >
            <li
              v-for="tag in prompt.tags"
              :key="tag.id"
              class="inline-flex items-center rounded-md border border-(--border-subtle) bg-(--bg-subtle) px-2 py-0.5 text-xs font-medium text-(--ink-secondary)"
              :data-tag="tag.id"
            >
              {{ tag.label }}
            </li>
          </ul>

          <button
            type="button"
            class="inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer"
            :class="
              isFavorite
                ? 'border-amber-400/60 bg-amber-50 text-amber-500 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-400'
                : 'border-(--border-subtle) bg-(--bg-page) text-(--ink-muted) hover:border-(--border-strong) hover:text-(--ink-primary)'
            "
            :aria-pressed="Boolean(isFavorite)"
            :aria-label="
              isFavorite
                ? `Retirer le Prompt ${prompt.title} des favoris`
                : `Ajouter le Prompt ${prompt.title} aux favoris`
            "
            :title="isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'"
            @click.stop="emit('toggleFavorite', prompt.id)"
          >
            <svg
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              :fill="isFavorite ? 'currentColor' : 'none'"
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
          </button>
        </div>
      </header>

      <h2
        class="mt-3 text-base font-semibold leading-snug tracking-tight text-(--ink-primary)"
      >
        <NuxtLink
          :to="promptRoute"
          class="hover:text-(--accent-ink) hover:underline hover:underline-offset-2"
        >
          {{ prompt.title }}
        </NuxtLink>
      </h2>

      <p class="mt-1.5 text-sm leading-relaxed text-(--ink-secondary)">
        {{ prompt.usageNote }}
      </p>

      <div
        v-if="hasFields"
        class="mt-3 flex flex-wrap items-center gap-1.5"
        aria-label="Fields optionnels"
      >
        <code
          v-for="field in prompt.fields"
          :key="field"
          class="rounded border border-(--field-border)/50 bg-(--field-bg) px-1.5 py-0.5 text-xs font-medium text-(--field-ink)"
        >
          &#123;&#123;{{ field }}&#125;&#125;
        </code>
      </div>
    </div>

    <footer
      class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-(--border-subtle) pt-3.5"
    >
      <NuxtLink
        :to="promptRoute"
        class="text-xs font-medium text-(--ink-muted) underline-offset-2 hover:text-(--ink-primary) hover:underline"
        :aria-label="`Voir tout le Prompt ${prompt.title}`"
      >
        Voir tout
      </NuxtLink>

      <div class="flex items-center gap-2">
        <button
          v-if="hasFields"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg border border-(--border-strong) bg-(--bg-surface) px-2.5 py-1.5 text-xs font-semibold text-(--ink-primary) transition-colors hover:border-(--accent) hover:text-(--accent-ink) cursor-pointer"
          :aria-label="`Remplir les Fields du Prompt ${prompt.title}`"
          @click.stop="emit('openFields', prompt)"
        >
          <svg
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20h9" />
            <path
              d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"
            />
          </svg>
          <span>Remplir ({{ prompt.fields.length }})</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          :class="
            isCopied
              ? 'bg-(--success)'
              : 'bg-(--accent) hover:bg-(--accent-hover)'
          "
          :aria-label="`Copier le Prompt ${prompt.title}`"
          @click.stop="emit('copy', prompt)"
        >
          <svg
            v-if="isCopied"
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <svg
            v-else
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
            <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
          </svg>
          <span aria-live="polite">
            {{ isCopied ? "Copié" : "Copier" }}
          </span>
        </button>
      </div>
    </footer>
  </article>
</template>
