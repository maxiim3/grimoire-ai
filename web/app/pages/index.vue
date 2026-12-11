<script setup lang="ts">
const { data: catalog } = await useCatalog();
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
      <section
        v-if="catalog && catalog.prompts.length > 0"
        class="prompt-grid"
        aria-label="Catalogue de Prompts"
      >
        <PromptCard
          v-for="prompt in catalog.prompts"
          :key="prompt.id"
          :prompt="prompt"
        />
      </section>
      <p v-else class="empty-state">
        Aucun Prompt disponible dans le catalogue.
      </p>
    </main>
  </div>
</template>
