import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  extractRawMarkdownBody,
  getCopyPayload,
  isPublishedPromptFile,
  type RawCatalogConfig,
  type RawPromptRecord,
} from "../app/utils/catalog";

describe("isPublishedPromptFile", () => {
  it("excludes underscore-prefixed template files and accepts published prompt slugs", () => {
    expect(isPublishedPromptFile("_template")).toBe(false);
    expect(isPublishedPromptFile("_template.md")).toBe(false);
    expect(isPublishedPromptFile("/_template")).toBe(false);
    expect(isPublishedPromptFile("debug-par-la-cause-racine")).toBe(true);
    expect(isPublishedPromptFile("/debug-par-la-cause-racine")).toBe(true);
  });
});

describe("extractRawMarkdownBody", () => {
  it("strips YAML frontmatter and preserves full raw Markdown body including Fields and code blocks", () => {
    const raw = [
      "---",
      'title: "Debug par la cause racine"',
      'category: "debug"',
      'usageNote: "Bug reproductible."',
      "---",
      "",
      "Analyse {{cible}} avant de corriger :",
      "- Reproduis le bug",
      "- Vérifie ```ts",
      "const x = '{{ignore}}';",
      "```",
      "",
    ].join("\n");

    expect(extractRawMarkdownBody(raw)).toBe(
      [
        "Analyse {{cible}} avant de corriger :",
        "- Reproduis le bug",
        "- Vérifie ```ts",
        "const x = '{{ignore}}';",
        "```",
      ].join("\n"),
    );
  });

  it("returns raw body unchanged (trimmed) when frontmatter is already absent", () => {
    const body = "Première ligne\n\nSeconde ligne avec {{focus}}.";
    expect(extractRawMarkdownBody(`\n${body}\n`)).toBe(body);
  });
});

describe("buildCatalog & getCopyPayload", () => {
  const sampleConfig: RawCatalogConfig = {
    categories: [
      { id: "debug", label: "Debug & Perf", order: 8 },
      { id: "decouverte", label: "Découverte", order: 1 },
    ],
    tags: [
      { id: "essentiel", label: "Essentiel" },
      { id: "sans-modif", label: "Sans modif" },
    ],
  };

  it("excludes _template entries, resolves category/tag labels, and orders by category.order then French title", () => {
    const rawPrompts: RawPromptRecord[] = [
      {
        stem: "_template",
        title: "Titre clair du prompt",
        category: "decouverte",
        usageNote: "Modèle interne.",
        tags: ["essentiel"],
        contextTags: ["modele"],
        rawbody: "---\ntitle: x\n---\nTexte modèle",
      },
      {
        stem: "debug-par-la-cause-racine",
        title: "Debug par la cause racine",
        category: "debug",
        usageNote: "Bug reproductible.",
        tags: ["essentiel"],
        contextTags: ["bug", "root-cause"],
        rawbody: "---\ntitle: Debug\n---\nTrouve la cause racine.",
      },
      {
        stem: "tour-du-repo",
        title: "Tour du repo",
        category: "decouverte",
        usageNote: "Nouveau dépôt.",
        tags: ["sans-modif"],
        contextTags: ["onboarding"],
        rawbody: "Cartographie le dépôt.",
      },
      {
        stem: "cartographier-l-impact",
        title: "Cartographier l'impact",
        category: "decouverte",
        usageNote: "Avant refactor.",
        tags: [],
        contextTags: ["impact"],
        rawbody: "Liste les dépendances de {{cible}}.",
      },
    ];

    const catalog = buildCatalog(rawPrompts, sampleConfig);

    expect(catalog.categories.map((c) => c.id)).toEqual([
      "decouverte",
      "debug",
    ]);
    expect(catalog.prompts.map((p) => p.id)).toEqual([
      "cartographier-l-impact",
      "tour-du-repo",
      "debug-par-la-cause-racine",
    ]);
    expect(catalog.prompts[2]?.category.label).toBe("Debug & Perf");
    expect(catalog.prompts[2]?.tags).toEqual([
      { id: "essentiel", label: "Essentiel" },
    ]);
  });

  it("truncates long prompt previews cleanly while getCopyPayload always returns the full raw Markdown body", () => {
    const longBody = [
      "Ligne 1 : cadre général et objectif précis de l'analyse.",
      "Ligne 2 : liste les risques critiques avant toute implémentation.",
      "Ligne 3 : sépare les faits vérifiés des hypothèses non confirmées.",
      "Ligne 4 : propose des arbitrages concis et réversibles.",
      "Ligne 5 : termine par deux questions ciblées sur le compromis clé.",
      "Ligne 6 : fin complète qui ne doit jamais disparaître à la copie.",
    ].join("\n");

    const catalog = buildCatalog(
      [
        {
          stem: "prompt-long",
          title: "Prompt long",
          category: "decouverte",
          usageNote: "Pour tester la troncature.",
          tags: [],
          contextTags: ["long"],
          rawbody: `---\ntitle: "Prompt long"\n---\n${longBody}`,
        },
      ],
      sampleConfig,
    );

    const prompt = catalog.prompts[0]!;
    expect(prompt.isTruncated).toBe(true);
    expect(prompt.previewText.length).toBeLessThan(longBody.length);
    expect(prompt.previewText.endsWith("…")).toBe(true);
    expect(getCopyPayload(prompt)).toBe(longBody);
  });
});
