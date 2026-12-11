<script setup lang="ts">
import { computed } from "vue";
import { tokenizePromptContent, type FieldValues } from "~/utils/fields";

const props = defineProps<{
  content: string;
  fieldValues?: FieldValues;
  preClass?: string;
}>();

const segments = computed(() =>
  tokenizePromptContent(props.content, props.fieldValues),
);
</script>

<template>
  <pre
    :class="preClass"
  ><template v-for="(segment, index) in segments" :key="index"><mark v-if="segment.kind === 'field'" class="field-token" :class="{ 'is-filled': segment.isFilled }" :data-field="segment.name" :title="segment.isFilled ? `Field {{${segment.name}}}` : `Field optionnel {{${segment.name}}}`">{{ segment.display }}</mark><span v-else-if="segment.kind === 'code'" class="prompt-code-token">{{ segment.value }}</span><template v-else>{{ segment.value }}</template></template></pre>
</template>
