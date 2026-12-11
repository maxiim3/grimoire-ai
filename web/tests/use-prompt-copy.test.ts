import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import type {
  PromptDetailView,
  PromptSummaryView,
} from "../app/application/catalog-engine";
import { usePromptCopy } from "../app/composables/usePromptCopy";
import { createInMemoryClipboardAdapter } from "../app/infrastructure/clipboard-adapter";

const SUMMARY: PromptSummaryView = {
  id: "diagnostiquer-bug",
  title: "Diagnostiquer un bug",
  category: { id: "debug", label: "Debug & Perf", order: 8 },
  usageNote: "Bug reproductible",
  tags: [{ id: "essentiel", label: "Essentiel" }],
  contextTags: ["bug"],
  fields: ["cible"],
  bucketId: 0,
};

const DETAIL: PromptDetailView = {
  ...SUMMARY,
  rawContent: "Analyse {{cible}} sans modifier le comportement.",
  previewText: "Analyse {{cible}} sans modifier le comportement.",
  isTruncated: false,
};

describe("usePromptCopy — injectable engine & clipboard seams", () => {
  it("loads rawContent from the injected engine when given a PromptSummaryView and substitutes filled Fields", async () => {
    const clipboard = createInMemoryClipboardAdapter();
    const getPrompt = vi.fn(async (id: string) =>
      id === DETAIL.id ? DETAIL : null,
    );

    const scope = effectScope();
    try {
      const api = scope.run(() =>
        usePromptCopy(ref(SUMMARY), {
          clipboard,
          engine: { getPrompt },
        }),
      )!;

      api.updateFieldValue("cible", "src/auth.ts");
      await api.copyPrompt();

      expect(getPrompt).toHaveBeenCalledTimes(1);
      expect(getPrompt).toHaveBeenCalledWith("diagnostiquer-bug");
      expect(api.copied.value).toBe(true);
      expect(api.copyError.value).toBeNull();
      expect(clipboard.lastCopied).toBe(
        "Analyse src/auth.ts sans modifier le comportement.",
      );
    } finally {
      scope.stop();
    }
  });

  it("surfaces an error when the injected engine returns null for an unknown Prompt", async () => {
    const clipboard = createInMemoryClipboardAdapter();
    const getPrompt = vi.fn(async () => null);

    const scope = effectScope();
    try {
      const api = scope.run(() =>
        usePromptCopy(ref(SUMMARY), {
          clipboard,
          engine: { getPrompt },
        }),
      )!;

      await api.copyPrompt();

      expect(api.copied.value).toBe(false);
      expect(api.copyError.value).toBe("Prompt introuvable");
      expect(clipboard.lastCopied).toBeNull();
    } finally {
      scope.stop();
    }
  });
});
