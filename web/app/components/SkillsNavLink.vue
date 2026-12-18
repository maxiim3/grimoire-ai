<script setup lang="ts">
import { isSkillsLinkVisible } from "~/utils/skill-snapshot";

// Lien masqué sur le site public : l'instantané n'y est jamais embarqué.
const visible = isSkillsLinkVisible(useRuntimeConfig().public);
</script>

<template>
  <NuxtLink
    v-if="visible"
    to="/skills"
    class="rounded-md border border-(--border-subtle) bg-(--bg-subtle) px-2.5 py-1 text-xs font-medium text-(--ink-secondary) hover:text-(--ink-primary)"
  >
    Skills
  </NuxtLink>
</template>
