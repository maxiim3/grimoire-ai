<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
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

const fieldValues = ref<Record<string, string>>({});
const copied = ref(false);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

watch(promptId, () => {
  fieldValues.value = {};
});

const hasFilledFields = computed(() =>
  Object.values(fieldValues.value).some((value) => value.trim().length > 0),
);

function fieldInputId(fieldName: string): string {
  return `detail-field-${fieldName}`;
}

function updateFieldValue(fieldName: string, value: string): void {
  fieldValues.value = {
    ...fieldValues.value,
    [fieldName]: value,
  };
}

function clearFieldValues(): void {
  fieldValues.value = {};
}

async function copyPrompt(): Promise<void> {
  if (!prompt.value) {
    return;
  }

  const payload = getCopyPayload(prompt.value, fieldValues.value);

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
          <div class="prompt-detail__section-header">
            <h2 class="prompt-detail__section-title">Fields</h2>
            <button
              v-if="hasFilledFields"
              type="button"
              class="reset-button"
              @click="clearFieldValues"
            >
              Effacer les Fields
            </button>
          </div>
          <p class="prompt-detail__fields-hint">
            Remplissage optionnel : une saisie met à jour toutes les occurrences
            du Field. Les Fields laissés vides conservent leur syntaxe brute
            <code>&#123;&#123;name&#125;&#125;</code> à la copie.
          </p>
          <div class="field-form-grid">
            <div
              v-for="field in prompt.fields"
              :key="field"
              class="field-form-item"
            >
              <label :for="fieldInputId(field)" class="field-chip">
                <code>&#123;&#123;{{ field }}&#125;&#125;</code>
              </label>
              <input
                :id="fieldInputId(field)"
                type="text"
                class="field-input"
                :value="fieldValues[field] ?? ''"
                :placeholder="`Optionnel — sinon {{${field}}} est conservé`"
                :aria-label="`Field ${field} (optionnel)`"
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

        <section class="prompt-detail__section" aria-label="Contenu du Prompt">
          <h2 class="prompt-detail__section-title">Prompt</h2>
          <div class="prompt-detail__body-wrapper">
            <PromptHighlightedText
              :content="prompt.rawContent"
              :field-values="fieldValues"
              pre-class="prompt-detail__body"
            />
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
