<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { findPromptById, getCopyPayload } from "~/utils/catalog";

const route = useRoute();
const promptId = computed(() => {
  const param = route.params.id;
  return Array.isArray(param) ? (param[0] ?? "") : String(param ?? "");
});

const { data: catalog } = await useCatalog();

const prompt = computed(() =>
  catalog.value ? findPromptById(catalog.value, promptId.value) : undefined,
);

if (!prompt.value) {
  throw createError({
    statusCode: 404,
    statusMessage: "Prompt introuvable",
    fatal: true,
  });
}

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

const copied = ref(false);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

async function copyPrompt(): Promise<void> {
  if (!prompt.value) {
    return;
  }

  const payload = getCopyPayload(prompt.value);

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(payload);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = payload;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    copied.value = true;
    if (resetTimer) {
      clearTimeout(resetTimer);
    }
    resetTimer = setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    copied.value = false;
  }
}

onBeforeUnmount(() => {
  if (resetTimer) {
    clearTimeout(resetTimer);
  }
});
</script>

<template>
  <div v-if="prompt" class="page-shell">
    <header class="site-header">
      <div class="site-header__inner site-header__inner--compact">
        <NuxtLink to="/" class="site-brand-link">Grimoire</NuxtLink>
        <NuxtLink to="/" class="back-link">← Retour au catalogue</NuxtLink>
      </div>
    </header>

    <main class="detail-main">
      <article class="prompt-detail" :data-prompt-id="prompt.id">
        <header class="prompt-detail__header">
          <div class="prompt-detail__taxonomy">
            <span
              class="category-pill"
              :data-category="prompt.category.id"
              :title="`Category : ${prompt.category.label}`"
            >
              {{ prompt.category.label }}
            </span>
            <ul
              v-if="prompt.tags.length > 0"
              class="tag-list"
              aria-label="Tags"
            >
              <li
                v-for="tag in prompt.tags"
                :key="tag.id"
                class="tag-pill"
                :data-tag="tag.id"
              >
                {{ tag.label }}
              </li>
            </ul>
          </div>

          <h1 class="prompt-detail__title">{{ prompt.title }}</h1>
          <p class="prompt-detail__usage-note">
            <span class="detail-meta-label">Usage note :</span>
            {{ prompt.usageNote }}
          </p>

          <div class="prompt-detail__actions">
            <button
              type="button"
              class="copy-button copy-button--lg"
              :class="{ 'is-copied': copied }"
              :aria-label="`Copier le Prompt ${prompt.title}`"
              @click="copyPrompt"
            >
              <span aria-live="polite">
                {{ copied ? "Copié ✓" : "Copier le Prompt" }}
              </span>
            </button>
          </div>
        </header>

        <section
          v-if="prompt.fields.length > 0"
          class="prompt-detail__section"
          aria-label="Fields"
        >
          <h2 class="prompt-detail__section-title">Fields</h2>
          <ul class="field-chip-list">
            <li v-for="field in prompt.fields" :key="field" class="field-chip">
              <code>&#123;&#123;{{ field }}&#125;&#125;</code>
            </li>
          </ul>
        </section>

        <section class="prompt-detail__section" aria-label="Contenu du Prompt">
          <h2 class="prompt-detail__section-title">Prompt</h2>
          <div class="prompt-detail__body-wrapper">
            <pre class="prompt-detail__body">{{ prompt.rawContent }}</pre>
          </div>
        </section>

        <section
          v-if="prompt.contextTags.length > 0"
          class="prompt-detail__section"
          aria-label="Context tags"
        >
          <h2 class="prompt-detail__section-title">Context tags</h2>
          <ul class="context-tag-list">
            <li
              v-for="contextTag in prompt.contextTags"
              :key="contextTag"
              class="context-tag-pill"
            >
              {{ contextTag }}
            </li>
          </ul>
        </section>
      </article>
    </main>
  </div>
</template>
