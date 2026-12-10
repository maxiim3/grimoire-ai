import { describe, expect, it } from "vitest";
import { Category, Prompt } from "../src/domain/catalog";
import {
  formatFieldLabel,
  formatPromptPreviewMarkdown,
  groupPromptsByCategory,
} from "../src/ui/prompt-presentation";

describe("Prompt presentation helpers", () => {
  it("formats preview markdown with title, blockquote usageNote, and highlights {{field}} outside code blocks", () => {
    const markdown = formatPromptPreviewMarkdown({
      title: "Diagnostic de bug",
      usageNote: "Bug reproductible avec stack trace.",
      content: [
        "Analyse {{fichier_cible}} pour corriger {{erreur}}.",
        "",
        "Ne touche pas `{{inline_ignore}}` ni :",
        "",
        "```ts",
        'const x = "{{fenced_ignore}}";',
        "```",
      ].join("\n"),
    });

    expect(markdown).toBe(
      [
        "## Diagnostic de bug",
        "",
        "> Bug reproductible avec stack trace.",
        "",
        "---",
        "",
        "Analyse `{{fichier_cible}}` pour corriger `{{erreur}}`.",
        "",
        "Ne touche pas `{{inline_ignore}}` ni :",
        "",
        "```ts",
        'const x = "{{fenced_ignore}}";',
        "```",
      ].join("\n"),
    );
  });

  it("humanizes field slugs into readable form labels", () => {
    expect(formatFieldLabel("erreur_critique")).toBe("Erreur critique");
    expect(formatFieldLabel("fichier-cible")).toBe("Fichier cible");
    expect(formatFieldLabel("contexte")).toBe("Contexte");
  });

  it("groups prompts by ordered SDLC categories, preserves in-category order, and omits empty categories", () => {
    const categories: readonly Category[] = [
      { id: "decouverte", label: "Découverte", order: 1 },
      { id: "cadrage", label: "Cadrage", order: 2 },
      { id: "debug", label: "Debug & Perf", order: 3 },
    ];
    const makePrompt = (id: string, category: string): Prompt => ({
      id,
      title: id,
      category,
      usageNote: "Note",
      tags: [],
      contextTags: [],
      content: "Contenu",
    });

    const grouped = groupPromptsByCategory(
      [
        makePrompt("bug-2", "debug"),
        makePrompt("tour", "decouverte"),
        makePrompt("bug-1", "debug"),
      ],
      categories,
    );

    expect(
      grouped.map((section) => ({
        categoryId: section.category.id,
        promptIds: section.prompts.map((p) => p.id),
      })),
    ).toEqual([
      { categoryId: "decouverte", promptIds: ["tour"] },
      { categoryId: "debug", promptIds: ["bug-2", "bug-1"] },
    ]);
  });
});
