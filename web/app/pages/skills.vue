<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  SKILL_AGENT_LABELS,
  SKILL_DESCRIPTION_MODEL_LIMIT,
  SKILL_MODE_LABELS,
  SKILL_ORIGIN_LABELS,
  searchSkills,
  type SkillEntry,
} from "../../../core/skills";
import { normalizeBaseUrl } from "~/utils/base-url";
import {
  loadSkillSnapshot,
  type SkillSnapshotState,
} from "~/utils/skill-snapshot";

useHead({ title: "Skills installés — Grimoire" });

const config = useRuntimeConfig();
const baseURL = normalizeBaseUrl(config.app.baseURL);
const state = ref<SkillSnapshotState | null>(null);
const query = ref("");
const openName = ref<string | null>(null);

onMounted(async () => {
  state.value = await loadSkillSnapshot(
    (url) => fetch(url, { cache: "no-store" }),
    baseURL,
  );
});

const skills = computed<readonly SkillEntry[]>(() =>
  state.value?.status === "ready"
    ? searchSkills(state.value.snapshot.skills, query.value)
    : [],
);
const snapshot = computed(() =>
  state.value?.status === "ready" ? state.value.snapshot : null,
);
const generatedAt = computed(() =>
  snapshot.value
    ? new Date(snapshot.value.generatedAt).toLocaleString("fr-FR")
    : "",
);

function toggle(name: string): void {
  openName.value = openName.value === name ? null : name;
}
</script>

<template>
  <div class="min-h-screen bg-(--bg-page) text-(--ink-primary)">
    <header class="border-b border-(--border-subtle) bg-(--bg-surface)">
      <div
        class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6"
      >
        <div class="max-w-2xl">
          <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">
            Skills installés
          </h1>
          <p class="mt-1 text-sm text-(--ink-secondary)">
            Skills d’agents lus sur cette machine, une entrée par skill.
          </p>
        </div>
        <div class="flex items-center gap-2.5">
          <NuxtLink
            to="/"
            class="rounded-md border border-(--border-subtle) px-2.5 py-1 text-sm text-(--ink-secondary) hover:text-(--ink-primary)"
          >
            Catalogue
          </NuxtLink>
          <ThemeToggle />
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <p v-if="state === null" class="text-sm text-(--ink-muted)">
        Chargement…
      </p>

      <section
        v-else-if="state.status !== 'ready'"
        class="rounded-xl border border-dashed border-(--border-strong) bg-(--bg-surface) p-8 text-center"
      >
        <h2 class="text-lg font-semibold">Aucun instantané de skills</h2>
        <p class="mx-auto mt-2 max-w-md text-sm text-(--ink-secondary)">
          <template v-if="state.status === 'invalid'">
            {{ state.reason }}
          </template>
          Cette page lit un instantané local, jamais publié. Génère-le depuis le
          dépôt avec <code class="font-mono">pnpm skills:snapshot</code>, puis
          rebuild la webapp locale.
        </p>
      </section>

      <template v-else>
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <input
            v-model="query"
            type="search"
            placeholder="Rechercher un skill, un déclencheur, un agent…"
            aria-label="Rechercher un skill"
            class="w-full max-w-md rounded-lg border border-(--border-subtle) bg-(--bg-surface) px-3 py-2 text-sm outline-none focus:border-(--accent)"
          />
          <p class="font-mono text-xs text-(--ink-muted)">
            {{ skills.length }} / {{ snapshot?.skills.length }} skills ·
            instantané du {{ generatedAt }}
          </p>
        </div>

        <ul class="flex flex-col gap-3">
          <li
            v-for="skill in skills"
            :key="skill.name"
            class="rounded-xl border border-(--border-subtle) bg-(--bg-surface) p-4"
            :class="skill.mode === 'disabled' ? 'opacity-60' : ''"
          >
            <button
              type="button"
              class="flex w-full flex-col gap-2 text-left"
              :aria-expanded="openName === skill.name"
              @click="toggle(skill.name)"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-sm font-semibold">{{
                  skill.name
                }}</span>
                <span
                  v-for="agent in skill.agents"
                  :key="agent"
                  class="rounded-md border border-(--accent-border) bg-(--accent-soft) px-2 py-0.5 text-xs text-(--accent-ink)"
                  :class="
                    skill.disabledFor.includes(agent) ? 'line-through' : ''
                  "
                  >{{ SKILL_AGENT_LABELS[agent] }}</span
                >
                <span
                  v-if="skill.mode !== 'automatic'"
                  class="rounded-md border border-(--field-border) bg-(--field-bg) px-2 py-0.5 text-xs text-(--field-ink)"
                  >{{ SKILL_MODE_LABELS[skill.mode] }}</span
                >
                <span
                  v-if="skill.divergent"
                  class="rounded-md border border-red-400 bg-red-50 px-2 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-200"
                  >Divergent</span
                >
              </div>
              <p class="text-sm text-(--ink-secondary)">
                <span class="font-medium text-(--ink-primary)">{{
                  skill.triggerSource === "first-sentence"
                    ? "Déclencheurs (repli, 1re phrase) :"
                    : "Déclencheurs :"
                }}</span>
                {{
                  skill.triggers.length > 0
                    ? skill.triggers.join(" · ")
                    : "aucun déclencheur dérivable"
                }}
              </p>
            </button>

            <div
              v-if="openName === skill.name"
              class="mt-4 flex flex-col gap-3 border-t border-(--border-subtle) pt-4"
            >
              <div>
                <h3 class="text-xs font-semibold uppercase text-(--ink-muted)">
                  Description vue par le modèle
                </h3>
                <p class="mt-1 whitespace-pre-line text-sm">
                  {{ skill.modelDescription }}
                </p>
                <p
                  v-if="skill.modelDescriptionTruncated"
                  class="mt-1 text-xs text-(--field-ink)"
                >
                  Coupée : {{ skill.modelDescriptionLength }} caractères, seuls
                  les {{ SKILL_DESCRIPTION_MODEL_LIMIT }} premiers sont vus.
                </p>
              </div>
              <ul class="font-mono text-xs text-(--ink-muted)">
                <li
                  v-for="copy in skill.copies"
                  :key="`${copy.agent}-${copy.path}`"
                >
                  {{ SKILL_ORIGIN_LABELS[copy.origin] }} →
                  {{ SKILL_AGENT_LABELS[copy.agent] }} · {{ copy.path }}
                </li>
              </ul>
              <pre
                class="max-h-[32rem] overflow-auto rounded-lg bg-(--bg-subtle) p-3 font-mono text-xs whitespace-pre-wrap"
                >{{ skill.markdown }}</pre>
            </div>
          </li>
        </ul>
      </template>
    </main>
  </div>
</template>
