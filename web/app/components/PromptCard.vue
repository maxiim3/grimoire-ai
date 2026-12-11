<script setup lang="ts">
import { computed } from "vue";
import { getPromptRoute, type WebPrompt } from "~/utils/catalog";

const props = defineProps<{
  prompt: WebPrompt;
}>();

const promptRoute = computed(() => getPromptRoute(props.prompt.id));
const { fieldValues, copied, updateFieldValue, copyPrompt } = usePromptCopy(
  () => props.prompt,
);

function fieldInputId(fieldName: string): string {
  return `card-${props.prompt.id}-field-${fieldName}`;
}

function onCardClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (
    target?.closest("button, a, input, label, textarea, .prompt-card__fields")
  ) {
    return;
  }
  const selection = window.getSelection()?.toString();
  if (selection && selection.length > 0) {
    return;
  }
  void navigateTo(promptRoute.value);
}
</script>

<template>
  <article
    class="prompt-card prompt-card--interactive"
    :data-prompt-id="prompt.id"
    @click="onCardClick"
  >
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

    <h2 class="prompt-card__title">
      <NuxtLink :to="promptRoute" class="prompt-card__title-link">
        {{ prompt.title }}
      </NuxtLink>
    </h2>
    <p class="prompt-card__usage-note">{{ prompt.usageNote }}</p>

    <div
      class="prompt-card__preview-wrapper"
      :class="{ 'is-truncated': prompt.isTruncated }"
    >
      <PromptHighlightedText
        :content="prompt.previewText"
        :field-values="fieldValues"
        pre-class="prompt-card__preview"
      />
    </div>

    <div
      v-if="prompt.fields.length > 0"
      class="prompt-card__fields"
      aria-label="Fields optionnels"
      @click.stop
    >
      <div v-for="field in prompt.fields" :key="field" class="field-input-row">
        <label :for="fieldInputId(field)" class="field-input-label">
          <code>&#123;&#123;{{ field }}&#125;&#125;</code>
        </label>
        <input
          :id="fieldInputId(field)"
          type="text"
          class="field-input field-input--compact"
          :value="fieldValues[field] ?? ''"
          placeholder="Optionnel"
          :aria-label="`Field ${field} (optionnel)`"
          @click.stop
          @input="
            updateFieldValue(field, ($event.target as HTMLInputElement).value)
          "
        />
      </div>
    </div>

    <footer class="prompt-card__footer">
      <NuxtLink
        :to="promptRoute"
        class="prompt-card__detail-link"
        :aria-label="`Voir tout le Prompt ${prompt.title}`"
      >
        Voir tout
      </NuxtLink>

      <button
        type="button"
        class="copy-button"
        :class="{ 'is-copied': copied }"
        :aria-label="`Copier le Prompt ${prompt.title}`"
        @click.stop="copyPrompt"
      >
        <span aria-live="polite">
          {{ copied ? "Copié ✓" : "Copier le Prompt" }}
        </span>
      </button>
    </footer>
  </article>
</template>
