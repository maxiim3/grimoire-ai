<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { getCopyPayload, type WebPrompt } from "~/utils/catalog";

const props = defineProps<{
  prompt: WebPrompt;
}>();

const copied = ref(false);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

async function copyPrompt(): Promise<void> {
  const payload = getCopyPayload(props.prompt);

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
  <article class="prompt-card" :data-prompt-id="prompt.id">
    <header class="prompt-card__header">
      <span
        class="category-pill"
        :data-category="prompt.category.id"
        :title="`Category : ${prompt.category.label}`"
      >
        {{ prompt.category.label }}
      </span>
      <ul v-if="prompt.tags.length > 0" class="tag-list" aria-label="Tags">
        <li
          v-for="tag in prompt.tags"
          :key="tag.id"
          class="tag-pill"
          :data-tag="tag.id"
        >
          {{ tag.label }}
        </li>
      </ul>
    </header>

    <h2 class="prompt-card__title">{{ prompt.title }}</h2>
    <p class="prompt-card__usage-note">{{ prompt.usageNote }}</p>

    <div
      class="prompt-card__preview-wrapper"
      :class="{ 'is-truncated': prompt.isTruncated }"
    >
      <pre class="prompt-card__preview">{{ prompt.previewText }}</pre>
    </div>

    <footer class="prompt-card__footer">
      <span v-if="prompt.isTruncated" class="prompt-card__truncated-hint">
        Aperçu tronqué — copie intégrale
      </span>
      <span v-else class="prompt-card__truncated-hint">Prompt complet</span>

      <button
        type="button"
        class="copy-button"
        :class="{ 'is-copied': copied }"
        :aria-label="`Copier le Prompt ${prompt.title}`"
        @click="copyPrompt"
      >
        <span aria-live="polite">
          {{ copied ? "Copié ✓" : "Copier le Prompt" }}
        </span>
      </button>
    </footer>
  </article>
</template>
