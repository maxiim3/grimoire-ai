<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import { parseCatalogUrl } from "~/domain/url-codec";
import { formatUnfilledFieldsNotice } from "~/utils/fields";

const route = useRoute();
const promptId = computed(() => {
  const param = route.params.id;
  return Array.isArray(param) ? (param[0] ?? "") : String(param ?? "");
});

const { data: prompt } = await usePromptDetail(promptId);

function createNotFoundError() {
  return createError({
    statusCode: 404,
    statusMessage: "Prompt introuvable",
    fatal: true,
  });
}

if (!prompt.value) {
  throw createNotFoundError();
}

watch(prompt, (value) => {
  if (!value) {
    showError(createNotFoundError());
  }
});

useHead(() => ({
  title: prompt.value
    ? `${prompt.value.title} — Grimoire`
    : "Prompt introuvable — Grimoire",
  meta: prompt.value
    ? [
        {
          name: "description",
          content: prompt.value.usageNote,
        },
      ]
    : [],
}));

const {
  hydrate: hydratePersonalState,
  isFavorite,
  toggleFavorite,
  recordCopy,
} = usePersonalState();

const {
  fieldValues,
  hasFilledFields,
  unfilledFields,
  copied,
  copyError,
  updateFieldValue,
  applyFieldValues,
  clearFieldValues,
  copyPrompt,
} = usePromptCopy(prompt, {
  onCopied: (id) => recordCopy(id),
});

const isCurrentFavorite = computed(() =>
  prompt.value ? isFavorite(prompt.value.id) : false,
);

const unfilledNotice = computed(() =>
  formatUnfilledFieldsNotice(unfilledFields.value.length),
);

function handleKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    void copyPrompt();
  }
}

onMounted(() => {
  hydratePersonalState();
  if (typeof window !== "undefined") {
    if (window.location.hash.length > 0) {
      const parsed = parseCatalogUrl({ hash: window.location.hash });
      if (Object.keys(parsed.fields).length > 0) {
        applyFieldValues(parsed.fields);
      }
    }
    window.addEventListener("keydown", handleKeydown);
  }
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleKeydown);
  }
});

function fieldInputId(fieldName: string): string {
  return `detail-field-${fieldName}`;
}
</script>

<template>
  <div v-if="prompt" class="min-h-screen bg-(--bg-page) text-(--ink-primary)">
    <header class="border-b border-(--border-subtle) bg-(--bg-surface)">
      <div
        class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6"
      >
        <nav aria-label="Fil d'Ariane" class="flex items-center gap-3">
          <NuxtLink
            to="/"
            class="text-base font-bold tracking-tight text-(--ink-primary) hover:text-(--accent-ink)"
          >
            Grimoire
          </NuxtLink>
          <span class="text-(--border-strong)" aria-hidden="true">/</span>
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-1 text-sm font-medium text-(--ink-secondary) hover:text-(--ink-primary)"
          >
            <svg
              class="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            <span>Retour au catalogue</span>
          </NuxtLink>
        </nav>

        <ThemeToggle />
      </div>
    </header>

    <main class="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <article
        class="rounded-xl border border-(--border-subtle) bg-(--bg-surface) p-5 sm:p-7"
        :data-prompt-id="prompt.id"
      >
        <header class="border-b border-(--border-subtle) pb-5">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="inline-flex items-center rounded-md border border-(--accent-border) bg-(--accent-soft) px-2.5 py-0.5 text-xs font-medium text-(--accent-ink)"
              :data-category="prompt.category.id"
              :title="`Category : ${prompt.category.label}`"
            >
              {{ prompt.category.label }}
            </span>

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
          </div>

          <h1
            class="mt-3 text-2xl font-bold tracking-tight text-(--ink-primary) sm:text-3xl"
          >
            {{ prompt.title }}
          </h1>

          <p class="mt-2 max-w-[72ch] text-sm leading-relaxed text-(--ink-secondary)">
            <span class="font-semibold text-(--ink-primary)">Usage note :</span>
            {{ prompt.usageNote }}
          </p>

          <div class="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
              :class="
                copied
                  ? 'bg-(--success)'
                  : 'bg-(--accent) hover:bg-(--accent-hover)'
              "
              :aria-label="`Copier le Prompt ${prompt.title}`"
              @click="copyPrompt"
            >
              <svg
                v-if="copied"
                class="h-4 w-4 shrink-0"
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
                class="h-4 w-4 shrink-0"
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
                {{ copied ? "Copié" : "Copier le Prompt" }}
              </span>
              <kbd
                v-if="!copied"
                class="hidden rounded bg-white/15 px-1.5 py-0.5 text-[11px] font-medium text-white sm:inline"
                aria-hidden="true"
              >
                ⌘↵
              </kbd>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer"
              :class="
                isCurrentFavorite
                  ? 'border-amber-400/60 bg-amber-50 text-amber-700 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-(--border-strong) bg-(--bg-page) text-(--ink-secondary) hover:border-(--accent) hover:text-(--ink-primary)'
              "
              :aria-pressed="isCurrentFavorite"
              :aria-label="
                isCurrentFavorite
                  ? `Retirer le Prompt ${prompt.title} des favoris`
                  : `Ajouter le Prompt ${prompt.title} aux favoris`
              "
              @click="toggleFavorite(prompt.id)"
            >
              <svg
                class="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                :fill="isCurrentFavorite ? 'currentColor' : 'none'"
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
              <span>{{ isCurrentFavorite ? "Favori" : "Ajouter aux favoris" }}</span>
            </button>

            <span
              v-if="copyError"
              class="text-xs font-medium text-red-700 dark:text-red-300"
              role="alert"
            >
              {{ copyError }}
            </span>
            <span
              v-else-if="unfilledNotice"
              class="rounded-md border border-(--field-border)/60 bg-(--field-bg) px-2.5 py-1 text-xs font-medium text-(--field-ink)"
              aria-live="polite"
            >
              {{ unfilledNotice }}
            </span>
            <span
              v-else-if="prompt.fields.length > 0"
              class="rounded-md border border-(--success-border) bg-(--success-soft) px-2.5 py-1 text-xs font-medium text-(--success-ink)"
              aria-live="polite"
            >
              Tous les Fields sont renseignés
            </span>
          </div>
        </header>

        <section
          v-if="prompt.fields.length > 0"
          class="border-b border-(--border-subtle) py-6"
          aria-label="Fields"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-base font-semibold text-(--ink-primary)">Fields</h2>
            <button
              v-if="hasFilledFields"
              type="button"
              class="text-xs font-medium text-(--accent-ink) underline underline-offset-2 hover:text-(--accent) cursor-pointer"
              @click="clearFieldValues"
            >
              Effacer les Fields
            </button>
          </div>

          <p class="mt-1 text-xs text-(--ink-muted)">
            Remplissage optionnel : une saisie met à jour toutes les occurrences
            du Field. Les Fields laissés vides conservent leur syntaxe brute
            <code class="rounded bg-(--bg-subtle) px-1 py-0.5">&#123;&#123;name&#125;&#125;</code>
            à la copie.
          </p>

          <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div
              v-for="field in prompt.fields"
              :key="field"
              class="space-y-1.5"
            >
              <label
                :for="fieldInputId(field)"
                class="block font-mono text-xs font-semibold text-(--ink-secondary)"
              >
                &#123;&#123;{{ field }}&#125;&#125;
              </label>
              <input
                :id="fieldInputId(field)"
                type="text"
                class="w-full rounded-lg border border-(--border-strong) bg-(--bg-page) px-3 py-2 text-sm text-(--ink-primary) placeholder:text-(--ink-muted) focus:border-(--accent)"
                :value="fieldValues[field] ?? ''"
                :placeholder="`Optionnel — sinon {{${field}}} est conservé`"
                :aria-label="`Field ${field} (optionnel)`"
                autocomplete="off"
                @input="
                  updateFieldValue(
                    field,
                    ($event.target as HTMLInputElement).value,
                  )
                "
              />
            </div>
          </div>
        </section>

        <section class="py-6" aria-label="Contenu du Prompt">
          <h2 class="text-base font-semibold text-(--ink-primary)">Prompt</h2>
          <div
            class="mt-3 rounded-lg border border-(--border-subtle) bg-(--bg-subtle) p-4 sm:p-5"
          >
            <PromptHighlightedText
              :content="prompt.rawContent"
              :field-values="fieldValues"
              pre-class="prompt-code-body"
            />
          </div>
        </section>

        <section
          v-if="prompt.contextTags.length > 0"
          class="border-t border-(--border-subtle) pt-5"
          aria-label="Context tags"
        >
          <h2 class="text-sm font-semibold text-(--ink-primary)">
            Context tags
          </h2>
          <ul class="mt-2.5 flex flex-wrap gap-1.5">
            <li
              v-for="contextTag in prompt.contextTags"
              :key="contextTag"
              class="rounded-md border border-(--border-subtle) bg-(--bg-page) px-2 py-0.5 font-mono text-xs text-(--ink-secondary)"
            >
              {{ contextTag }}
            </li>
          </ul>
        </section>
      </article>
    </main>
  </div>
</template>
