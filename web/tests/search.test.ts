import { describe, expect, it } from "vitest";
import type { WebPrompt } from "../app/utils/catalog";
import {
  createDefaultFilters,
  filterPrompts,
  hasActiveFilters,
  shouldFocusSearchOnKeydown,
} from "../app/utils/search";

function makePrompt(
  overrides: Partial<WebPrompt> & Pick<WebPrompt, "id" | "title">,
): WebPrompt {
  return {
    id: overrides.id,
    title: overrides.title,
    category: overrides.category ?? {
      id: "decouverte",
      label: "Découverte",
      order: 1,
    },
    usageNote: overrides.usageNote ?? "Usage note par défaut.",
    tags: overrides.tags ?? [],
    contextTags: overrides.contextTags ?? [],
    fields: overrides.fields ?? [],
    rawContent: overrides.rawContent ?? "Contenu par défaut.",
    previewText: overrides.previewText ?? "Contenu par défaut.",
    isTruncated: overrides.isTruncated ?? false,
  };
}

const SAMPLE_PROMPTS: readonly WebPrompt[] = [
  makePrompt({
    id: "debug-par-la-cause-racine",
    title: "Debug par la cause racine",
    category: { id: "debug", label: "Debug & Perf", order: 8 },
    usageNote: "Bug reproductible à isoler avant correctif.",
    tags: [{ id: "essentiel", label: "Essentiel" }],
    contextTags: ["bug", "root-cause", "stack-trace", "diagnostic"],
    rawContent:
      "Formule des hypothèses vérifiables et prouve la cause racine avant de patcher.",
  }),
  makePrompt({
    id: "tranches-verticales",
    title: "Découper en tranches verticales",
    category: { id: "planification", label: "Plan & Archi", order: 3 },
    usageNote: "Plan ou spec à livrer incrémentalement.",
    tags: [
      { id: "essentiel", label: "Essentiel" },
      { id: "sans-modif", label: "Sans modif" },
    ],
    contextTags: ["tracer-bullet", "vertical-slice", "roadmap", "decoupage"],
    rawContent:
      "Découpe le plan en tranches verticales livrables de bout en bout.",
  }),
  makePrompt({
    id: "passation-de-contexte",
    title: "Passation de contexte",
    category: { id: "contexte", label: "Session & Contexte", order: 10 },
    usageNote: "Fin de session ou changement de fenêtre de contexte.",
    tags: [{ id: "session-neuve", label: "Session neuve" }],
    contextTags: ["handoff", "clear", "relais", "reprise"],
    rawContent:
      "Résume l'état exact dans docs/notes/{{nom_note}}.md sans duplication.",
  }),
];

describe("filterPrompts — text search", () => {
  it("matches case-insensitively and accent-insensitively across title, usageNote, rawContent, and contextTags (including English jargon)", () => {
    // Title with accent stripped & uppercase
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "DECOUPER",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["tranches-verticales"]);

    // Usage note with accent stripped
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "fenetre",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["passation-de-contexte"]);

    // Raw content with accent stripped
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "hypotheses verifiables",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["debug-par-la-cause-racine"]);

    // English jargon in contextTags (both hyphenated and space-separated)
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "root-cause",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["debug-par-la-cause-racine"]);

    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "tracer bullet",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["tranches-verticales"]);

    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "HANDOFF",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["passation-de-contexte"]);
  });

  it("requires all whitespace-separated query tokens to match (AND logic) and preserves order when query is blank", () => {
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "   ",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual([
      "debug-par-la-cause-racine",
      "tranches-verticales",
      "passation-de-contexte",
    ]);

    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "bug patcher",
        categoryId: null,
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["debug-par-la-cause-racine"]);

    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "bug handoff",
        categoryId: null,
        tagIds: [],
      }),
    ).toEqual([]);
  });
});

describe("filterPrompts — Category & Tag combined filters", () => {
  it("filters by Category, by one or multiple Tags (AND), and combines Category + Tag + text search", () => {
    // Category only
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "",
        categoryId: "planification",
        tagIds: [],
      }).map((p) => p.id),
    ).toEqual(["tranches-verticales"]);

    // Single Tag
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "",
        categoryId: null,
        tagIds: ["essentiel"],
      }).map((p) => p.id),
    ).toEqual(["debug-par-la-cause-racine", "tranches-verticales"]);

    // Multiple Tags (AND)
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "",
        categoryId: null,
        tagIds: ["essentiel", "sans-modif"],
      }).map((p) => p.id),
    ).toEqual(["tranches-verticales"]);

    // Category + Tag + text query matching
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "vertical-slice",
        categoryId: "planification",
        tagIds: ["sans-modif"],
      }).map((p) => p.id),
    ).toEqual(["tranches-verticales"]);

    // Category + Tag + text query yielding empty set
    expect(
      filterPrompts(SAMPLE_PROMPTS, {
        query: "root-cause",
        categoryId: "planification",
        tagIds: ["essentiel"],
      }),
    ).toEqual([]);
  });

  it("reports whether any filter is active and provides a clean default reset state", () => {
    const defaults = createDefaultFilters();
    expect(defaults).toEqual({ query: "", categoryId: null, tagIds: [] });
    expect(hasActiveFilters(defaults)).toBe(false);
    expect(
      hasActiveFilters({ query: "   ", categoryId: null, tagIds: [] }),
    ).toBe(false);
    expect(
      hasActiveFilters({ query: "debug", categoryId: null, tagIds: [] }),
    ).toBe(true);
    expect(
      hasActiveFilters({ query: "", categoryId: "debug", tagIds: [] }),
    ).toBe(true);
    expect(
      hasActiveFilters({ query: "", categoryId: null, tagIds: ["essentiel"] }),
    ).toBe(true);
  });
});

describe("shouldFocusSearchOnKeydown — '/' shortcut guard", () => {
  it("triggers on plain '/' when focus is outside editable elements", () => {
    expect(
      shouldFocusSearchOnKeydown({ key: "/", target: { tagName: "BODY" } }),
    ).toBe(true);
    expect(
      shouldFocusSearchOnKeydown({ key: "/", target: { tagName: "BUTTON" } }),
    ).toBe(true);
    expect(shouldFocusSearchOnKeydown({ key: "/", target: null })).toBe(true);
  });

  it("ignores other keys, modifier combinations, and already-handled events", () => {
    expect(
      shouldFocusSearchOnKeydown({ key: "k", target: { tagName: "BODY" } }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({
        key: "/",
        ctrlKey: true,
        target: { tagName: "BODY" },
      }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({
        key: "/",
        metaKey: true,
        target: { tagName: "BODY" },
      }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({
        key: "/",
        altKey: true,
        target: { tagName: "BODY" },
      }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({
        key: "/",
        defaultPrevented: true,
        target: { tagName: "BODY" },
      }),
    ).toBe(false);
  });

  it("ignores '/' when focused inside input, textarea, select, or contenteditable", () => {
    expect(
      shouldFocusSearchOnKeydown({ key: "/", target: { tagName: "INPUT" } }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({ key: "/", target: { tagName: "textarea" } }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({ key: "/", target: { tagName: "SELECT" } }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({
        key: "/",
        target: { tagName: "DIV", isContentEditable: true },
      }),
    ).toBe(false);
    expect(
      shouldFocusSearchOnKeydown({
        key: "/",
        target: {
          tagName: "SPAN",
          isContentEditable: false,
          closest: (selector: string) =>
            selector.includes("contenteditable") ? {} : null,
        },
      }),
    ).toBe(false);
  });
});
