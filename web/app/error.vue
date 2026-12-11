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
  <div class="page-shell">
    <header class="site-header">
      <div class="site-header__inner site-header__inner--compact">
        <NuxtLink
          to="/"
          class="site-brand-link"
          @click.prevent="returnToCatalog"
        >
          Grimoire
        </NuxtLink>
      </div>
    </header>

    <main class="error-main">
      <section class="error-panel" aria-labelledby="error-title">
        <p class="error-panel__code">{{ statusCode }}</p>
        <h1 id="error-title" class="error-panel__title">
          {{ isNotFound ? "Prompt introuvable" : "Une erreur est survenue" }}
        </h1>
        <p class="error-panel__message">
          {{
            isNotFound
              ? "Ce Prompt n'existe pas ou n'est pas publié dans le catalogue Grimoire."
              : error.statusMessage || "Impossible d'afficher cette page."
          }}
        </p>
        <NuxtLink
          to="/"
          class="copy-button copy-button--lg error-panel__cta"
          @click.prevent="returnToCatalog"
        >
          ← Retour au catalogue
        </NuxtLink>
      </section>
    </main>
  </div>
</template>
