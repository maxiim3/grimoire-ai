<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import type {
  PromptDetailView,
  PromptSummaryView,
} from "~/application/catalog-engine";
import { getPromptRoute } from "~/utils/catalog";
import { formatUnfilledFieldsNotice } from "~/utils/fields";

const props = defineProps<{
  prompt: PromptSummaryView | null;
  initialFieldValues?: Readonly<Record<string, string>>;
}>();

const emit = defineEmits<{
  close: [];
  copied: [promptId: string];
}>();

const engine = useCatalogEngine();
const { recordCopy } = usePersonalState();
const dialogRef = ref<HTMLDialogElement | null>(null);
const closeButtonRef = ref<HTMLButtonElement | null>(null);
const loadedDetail = ref<PromptDetailView | null>(null);
const isLoadingDetail = ref(false);
const loadError = ref<string | null>(null);

let previouslyFocused: HTMLElement | null = null;
let loadSequence = 0;

const activeCopyTarget = computed(
  () => loadedDetail.value ?? props.prompt ?? null,
);

const {
  fieldValues,
  hasFilledFields,
  unfilledFields,
  copied,
  copyError,
  updateFieldValue,
  applyFieldValues,
  clearFieldValues,
  copyPrompt,
} = usePromptCopy(activeCopyTarget, {
  onCopied: (promptId) => recordCopy(promptId),
});

const unfilledNotice = computed(() =>
  formatUnfilledFieldsNotice(unfilledFields.value.length),
);

const promptRoute = computed(() =>
  props.prompt ? getPromptRoute(props.prompt.id) : "/",
);

function fieldInputId(fieldName: string): string {
  return `drawer-field-${fieldName}`;
}

async function openDialog(summary: PromptSummaryView): Promise<void> {
  if (import.meta.client) {
    previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }

  loadedDetail.value = null;
  loadError.value = null;
  isLoadingDetail.value = true;

  const seq = ++loadSequence;

  await nextTick();
  const dialog = dialogRef.value;
  if (dialog && !dialog.open) {
    dialog.showModal();
  }

  if (props.initialFieldValues) {
    applyFieldValues(props.initialFieldValues);
  }

  await nextTick();
  const firstInput = dialog?.querySelector<HTMLInputElement>("input") ?? null;
  if (firstInput) {
    firstInput.focus();
  } else {
    closeButtonRef.value?.focus();
  }

  try {
    const detail = await engine.getPrompt(summary.id);
    if (seq !== loadSequence) {
      return;
    }
    loadedDetail.value = detail;
    if (!detail) {
      loadError.value = "Impossible de charger le contenu complet de ce Prompt.";
    }
  } catch (error) {
    if (seq !== loadSequence) {
      return;
    }
    loadError.value =
      error instanceof Error ? error.message : "Erreur de chargement du Prompt.";
  } finally {
    if (seq === loadSequence) {
      isLoadingDetail.value = false;
    }
  }
}

function closeDialog(): void {
  loadSequence++;
  const dialog = dialogRef.value;
  if (dialog?.open) {
    dialog.close();
  }
  if (previouslyFocused && previouslyFocused.isConnected) {
    previouslyFocused.focus();
  }
  previouslyFocused = null;
}

watch(
  () => props.prompt,
  (nextPrompt) => {
    if (nextPrompt) {
      void openDialog(nextPrompt);
    } else {
      closeDialog();
    }
  },
  { immediate: true },
);

function handleCancel(event: Event): void {
  event.preventDefault();
  emit("close");
}

function handleBackdropClick(event: MouseEvent): void {
  if (event.target === dialogRef.value) {
    emit("close");
  }
}

async function handleCopy(): Promise<void> {
  await copyPrompt();
  if (copied.value && props.prompt) {
    emit("copied", props.prompt.id);
  }
}

function handleDrawerKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    void handleCopy();
  }
}

onBeforeUnmount(() => {
  closeDialog();
});
</script>

<template>
  <dialog
    ref="dialogRef"
    class="field-drawer-dialog"
    aria-labelledby="field-drawer-title"
    @cancel="handleCancel"
    @click="handleBackdropClick"
    @keydown="handleDrawerKeydown"
  >
    <div v-if="prompt" class="flex h-full flex-col">
      <header
        class="flex items-start justify-between gap-4 border-b border-(--border-subtle) px-5 py-4"
      >
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="inline-flex items-center rounded-md border border-(--accent-border) bg-(--accent-soft) px-2 py-0.5 text-xs font-medium text-(--accent-ink)"
            >
              {{ prompt.category.label }}
            </span>
            <span
              v-for="tag in prompt.tags"
              :key="tag.id"
              class="inline-flex items-center rounded-md border border-(--border-subtle) bg-(--bg-subtle) px-2 py-0.5 text-xs font-medium text-(--ink-secondary)"
            >
              {{ tag.label }}
            </span>
          </div>
          <h2
            id="field-drawer-title"
            class="mt-2 text-lg font-semibold tracking-tight text-(--ink-primary)"
          >
            {{ prompt.title }}
          </h2>
          <p class="mt-1 text-sm text-(--ink-secondary)">
            {{ prompt.usageNote }}
          </p>
        </div>

        <button
          ref="closeButtonRef"
          type="button"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-(--border-subtle) bg-(--bg-surface) text-(--ink-secondary) transition-colors hover:border-(--border-strong) hover:text-(--ink-primary) cursor-pointer"
          aria-label="Fermer le tiroir des Fields"
          @click="emit('close')"
        >
          <svg
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </header>

      <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <section v-if="prompt.fields.length > 0" aria-label="Fields optionnels">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-(--ink-primary)">
              Fields optionnels
            </h3>
            <button
              v-if="hasFilledFields"
              type="button"
              class="text-xs font-medium text-(--accent-ink) underline underline-offset-2 hover:text-(--accent) cursor-pointer"
              @click="clearFieldValues"
            >
              Effacer les Fields
            </button>
          </div>
          <p class="mt-1 text-xs text-(--ink-muted)">
            Chaque Field est optionnel : laissé vide, sa syntaxe brute
            <code class="rounded bg-(--bg-subtle) px-1 py-0.5">&#123;&#123;name&#125;&#125;</code>
            est conservée à la copie.
          </p>

          <div class="mt-3 space-y-3">
            <div
              v-for="field in prompt.fields"
              :key="field"
              class="space-y-1"
            >
              <label
                :for="fieldInputId(field)"
                class="block font-mono text-xs font-semibold text-(--ink-secondary)"
              >
                &#123;&#123;{{ field }}&#125;&#125;
              </label>
              <input
                :id="fieldInputId(field)"
                type="text"
                class="w-full rounded-lg border border-(--border-strong) bg-(--bg-page) px-3 py-2 text-sm text-(--ink-primary) placeholder:text-(--ink-muted) focus:border-(--accent)"
                :value="fieldValues[field] ?? ''"
                :placeholder="`Valeur pour {{${field}}} (optionnel)`"
                :aria-label="`Field ${field} (optionnel)`"
                autocomplete="off"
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

        <section aria-label="Aperçu du Prompt">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-(--ink-primary)">
              Aperçu en direct
            </h3>
            <NuxtLink
              :to="promptRoute"
              class="text-xs font-medium text-(--accent-ink) underline underline-offset-2 hover:text-(--accent)"
              @click="emit('close')"
            >
              Ouvrir la fiche complète
            </NuxtLink>
          </div>

          <div
            class="mt-2 rounded-lg border border-(--border-subtle) bg-(--bg-subtle) p-3.5"
          >
            <p
              v-if="isLoadingDetail"
              class="text-xs text-(--ink-muted)"
              role="status"
            >
              Chargement du contenu du Prompt…
            </p>
            <p
              v-else-if="loadError"
              class="text-xs font-medium text-red-700 dark:text-red-300"
              role="alert"
            >
              {{ loadError }}
            </p>
            <PromptHighlightedText
              v-else-if="loadedDetail"
              :content="loadedDetail.rawContent"
              :field-values="fieldValues"
              pre-class="prompt-code-body"
            />
          </div>
        </section>
      </div>

      <footer
        class="border-t border-(--border-subtle) bg-(--bg-page) px-5 py-3.5"
      >
        <div
          class="flex flex-wrap items-center justify-between gap-3"
        >
          <div class="min-w-0 text-xs" aria-live="polite">
            <p
              v-if="copyError"
              class="font-medium text-red-700 dark:text-red-300"
            >
              {{ copyError }}
            </p>
            <p
              v-else-if="unfilledNotice"
              class="font-medium text-(--field-ink)"
            >
              {{ unfilledNotice }}
            </p>
            <p
              v-else-if="prompt.fields.length > 0"
              class="font-medium text-(--success-ink)"
            >
              Tous les Fields sont renseignés
            </p>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-lg border border-(--border-subtle) bg-(--bg-surface) px-3 py-2 text-sm font-medium text-(--ink-secondary) transition-colors hover:border-(--border-strong) hover:text-(--ink-primary) cursor-pointer"
              @click="emit('close')"
            >
              Fermer
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors cursor-pointer"
              :class="
                copied
                  ? 'bg-(--success)'
                  : 'bg-(--accent) hover:bg-(--accent-hover)'
              "
              @click="handleCopy"
            >
              <svg
                v-if="copied"
                class="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <svg
                v-else
                class="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
              </svg>
              <span aria-live="polite">
                {{ copied ? "Copié" : "Copier le Prompt" }}
              </span>
              <kbd
                v-if="!copied"
                class="hidden rounded bg-white/15 px-1.5 py-0.5 text-[11px] font-medium text-white sm:inline"
                aria-hidden="true"
              >
                ⌘↵
              </kbd>
            </button>
          </div>
        </div>
      </footer>
    </div>
  </dialog>
</template>
