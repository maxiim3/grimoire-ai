<script setup lang="ts">
import { computed } from "vue";
import type { NuxtError } from "#app";

const props = defineProps<{
  error: NuxtError;
}>();

const statusCode = computed(() => props.error?.statusCode ?? 404);
const isNotFound = computed(() => statusCode.value === 404);

useHead(() => ({
  title: isNotFound.value
    ? "404 — Prompt introuvable — Grimoire"
    : `Erreur ${statusCode.value} — Grimoire`,
}));

function returnToCatalog(): void {
  void clearError({ redirect: "/" });
}
</script>

<template>
  <div class="min-h-screen bg-(--bg-page) text-(--ink-primary)">
    <header class="border-b border-(--border-subtle) bg-(--bg-surface)">
      <div
        class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6"
      >
        <NuxtLink
          to="/"
          class="text-base font-bold tracking-tight text-(--ink-primary) hover:text-(--accent-ink)"
          @click.prevent="returnToCatalog"
        >
          Grimoire
        </NuxtLink>

        <ThemeToggle />
      </div>
    </header>

    <main class="mx-auto flex max-w-2xl items-center justify-center px-4 py-16 sm:px-6">
      <section
        class="w-full rounded-xl border border-(--border-subtle) bg-(--bg-surface) p-8 text-center"
        aria-labelledby="error-title"
      >
        <p class="font-mono text-4xl font-bold text-(--accent)">
          {{ statusCode }}
        </p>
        <h1
          id="error-title"
          class="mt-3 text-2xl font-bold tracking-tight text-(--ink-primary)"
        >
          {{ isNotFound ? "Prompt introuvable" : "Une erreur est survenue" }}
        </h1>
        <p class="mt-2 text-sm text-(--ink-secondary)">
          {{
            isNotFound
              ? "Ce Prompt n'existe pas ou n'est pas publié dans le catalogue Grimoire."
              : error.statusMessage || "Impossible d'afficher cette page."
          }}
        </p>
        <NuxtLink
          to="/"
          class="mt-6 inline-flex items-center gap-2 rounded-lg bg-(--accent) px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-(--accent-hover)"
          @click.prevent="returnToCatalog"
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
      </section>
    </main>
  </div>
</template>
