import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from "vue";
import {
  preparePromptCopy,
  type PromptDetailView,
  type PromptSummaryView,
} from "~/application/catalog-engine";
import {
  createBrowserClipboardAdapter,
  type ClipboardPort,
} from "~/infrastructure/clipboard-adapter";
import { useCatalogEngine } from "./useCatalog";

const COPY_FEEDBACK_MS = 1800;

export type CopyablePrompt = PromptSummaryView | PromptDetailView;

function hasRawContent(prompt: CopyablePrompt): prompt is PromptDetailView {
  return "rawContent" in prompt && typeof prompt.rawContent === "string";
}

export interface PromptCopyEnginePort {
  getPrompt(id: string): Promise<PromptDetailView | null>;
}

export interface UsePromptCopyOptions {
  readonly clipboard?: ClipboardPort;
  readonly engine?: PromptCopyEnginePort;
  readonly onCopied?: (promptId: string) => void;
}

export function usePromptCopy(
  prompt: MaybeRefOrGetter<CopyablePrompt | null | undefined>,
  options: UsePromptCopyOptions = {},
) {
  const clipboard = options.clipboard ?? createBrowserClipboardAdapter();
  const fieldValues = ref<Record<string, string>>({});
  const copied = ref(false);
  const copyError = ref<string | null>(null);
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  function clearResetTimer(): void {
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = undefined;
    }
  }

  watch(
    () => toValue(prompt)?.id,
    () => {
      fieldValues.value = {};
      copied.value = false;
      copyError.value = null;
      clearResetTimer();
    },
  );

  const hasFilledFields = computed(() =>
    Object.values(fieldValues.value).some((value) => value.trim().length > 0),
  );

  const unfilledFields = computed<readonly string[]>(() => {
    const current = toValue(prompt);
    if (!current) {
      return [];
    }
    if (hasRawContent(current)) {
      return preparePromptCopy(current, fieldValues.value).unfilledFields;
    }
    return current.fields.filter((name) => {
      const val = fieldValues.value[name];
      return typeof val !== "string" || val.trim().length === 0;
    });
  });

  function updateFieldValue(fieldName: string, value: string): void {
    fieldValues.value = {
      ...fieldValues.value,
      [fieldName]: value,
    };
  }

  function applyFieldValues(values: Readonly<Record<string, string>>): void {
    const current = toValue(prompt);
    const allowedFields = current ? new Set(current.fields) : null;
    const next: Record<string, string> = { ...fieldValues.value };
    for (const [key, value] of Object.entries(values)) {
      if ((!allowedFields || allowedFields.has(key)) && value.trim().length > 0) {
        next[key] = value;
      }
    }
    fieldValues.value = next;
  }

  function clearFieldValues(): void {
    fieldValues.value = {};
  }

  async function copyPrompt(): Promise<void> {
    const currentPrompt = toValue(prompt);
    if (!currentPrompt) {
      return;
    }

    copyError.value = null;

    let doc: { readonly rawContent: string } | null = null;
    if (hasRawContent(currentPrompt)) {
      doc = currentPrompt;
    } else {
      try {
        const engine = options.engine ?? useCatalogEngine();
        doc = await engine.getPrompt(currentPrompt.id);
      } catch (error) {
        copied.value = false;
        copyError.value =
          error instanceof Error ? error.message : String(error);
        return;
      }
    }

    if (!doc) {
      copied.value = false;
      copyError.value = "Prompt introuvable";
      return;
    }

    const prepared = preparePromptCopy(doc, fieldValues.value);
    const result = await clipboard.writeText(prepared.text);

    if (result.ok) {
      copied.value = true;
      copyError.value = null;
      options.onCopied?.(currentPrompt.id);
      clearResetTimer();
      resetTimer = setTimeout(() => {
        copied.value = false;
      }, COPY_FEEDBACK_MS);
    } else {
      copied.value = false;
      copyError.value = result.error ?? "Échec de la copie";
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(clearResetTimer);
  }

  return {
    fieldValues,
    hasFilledFields,
    unfilledFields,
    copied,
    copyError,
    updateFieldValue,
    applyFieldValues,
    clearFieldValues,
    copyPrompt,
  };
}
