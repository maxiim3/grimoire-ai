import {
  computed,
  onBeforeUnmount,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from "vue";
import { getCopyPayload, type WebPrompt } from "~/utils/catalog";

const COPY_FEEDBACK_MS = 1800;

export function usePromptCopy(prompt: MaybeRefOrGetter<WebPrompt | undefined>) {
  const fieldValues = ref<Record<string, string>>({});
  const copied = ref(false);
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
      clearResetTimer();
    },
  );

  const hasFilledFields = computed(() =>
    Object.values(fieldValues.value).some((value) => value.trim().length > 0),
  );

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
    const currentPrompt = toValue(prompt);
    if (!currentPrompt) {
      return;
    }

    const payload = getCopyPayload(currentPrompt, fieldValues.value);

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
      clearResetTimer();
      resetTimer = setTimeout(() => {
        copied.value = false;
      }, COPY_FEEDBACK_MS);
    } catch {
      copied.value = false;
    }
  }

  onBeforeUnmount(clearResetTimer);

  return {
    fieldValues,
    hasFilledFields,
    copied,
    updateFieldValue,
    clearFieldValues,
    copyPrompt,
  };
}
