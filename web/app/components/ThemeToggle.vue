<script setup lang="ts">
import { computed } from "vue";

const { theme, toggleTheme } = useTheme();
const isDark = computed(() => theme.value === "dark");
const buttonLabel = computed(() =>
  isDark.value ? "Passer en thème clair" : "Passer en thème sombre",
);
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-surface) px-2.5 py-1.5 text-xs font-medium text-(--ink-secondary) transition-colors hover:border-(--border-strong) hover:text-(--ink-primary) cursor-pointer"
    :aria-label="buttonLabel"
    :aria-pressed="isDark"
    :title="buttonLabel"
    @click="toggleTheme"
  >
    <svg
      v-if="isDark"
      class="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
    <svg
      v-else
      class="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
    <span class="hidden sm:inline">{{ isDark ? "Clair" : "Sombre" }}</span>
  </button>
</template>
