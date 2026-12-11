import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  findPromptById,
  getCopyPayload,
  getPromptRoute,
  getPublishedPromptRoutes,
  type RawCatalogConfig,
  type RawPromptRecord,
} from "../app/utils/catalog";

const PROMPTS_DIR = fileURLToPath(
  new URL("../../assets/prompts", import.meta.url),
);

const SAMPLE_CONFIG: RawCatalogConfig = {
  categories: [
    { id: "decouverte", label: "Découverte", order: 1 },
    { id: "lecture", label: "Lecture", order: 4 },
  ],
  tags: [
    { id: "essentiel", label: "Essentiel" },
    { id: "sans-modif", label: "Sans modif" },
  ],
};

const SAMPLE_RECORDS: RawPromptRecord[] = [
  {
    stem: "_template",
    title: "Modèle interne",
    category: "decouverte",
    usageNote: "Ne jamais publier.",
    tags: [],
    contextTags: ["modele"],
    rawbody: "Corps modèle",
  },
  {
    stem: "cartographier-l-impact",
    title: "Cartographier l'impact",
    category: "decouverte",
    usageNote: "Avant refactor.",
    tags: ["sans-modif"],
    contextTags: ["impact", "blast-radius"],
    rawbody: "Liste les dépendances de {{cible}}.",
  },
];

describe("findPromptById & getPromptRoute", () => {
  it("returns the matching published Prompt when the id exists and undefined for unknown or template ids", () => {
    const catalog = buildCatalog(SAMPLE_RECORDS, SAMPLE_CONFIG);

    const found = findPromptById(catalog, "cartographier-l-impact");
    expect(found).toBeDefined();
    expect(found?.id).toBe("cartographier-l-impact");
    expect(found?.title).toBe("Cartographier l'impact");

    expect(findPromptById(catalog, "prompt-inexistant")).toBeUndefined();
    expect(findPromptById(catalog, "_template")).toBeUndefined();
    expect(findPromptById(catalog, "")).toBeUndefined();
  });

  it("builds a shareable direct route path for a Prompt id", () => {
    expect(getPromptRoute("cartographier-l-impact")).toBe(
      "/prompts/cartographier-l-impact",
    );
  });
});

describe("getPublishedPromptRoutes", () => {
  it("keeps only published Markdown files, excludes underscore templates and non-Markdown files, and returns sorted routes", () => {
    const routes = getPublishedPromptRoutes([
      "config.json",
      "_template.md",
      "tour-du-repo.md",
      "cartographier-l-impact.md",
      "_draft.md",
    ]);

    expect(routes).toEqual([
      "/prompts/cartographier-l-impact",
      "/prompts/tour-du-repo",
    ]);
  });

  it("generates routes for all 59 published Prompts in ../assets/prompts and excludes _template", () => {
    const entries = readdirSync(PROMPTS_DIR);
    const routes = getPublishedPromptRoutes(entries);

    expect(routes).toHaveLength(59);
    expect(routes).toContain("/prompts/format-de-lecture-des-plans");
    expect(routes).toContain("/prompts/cartographier-l-impact");
    expect(routes).toContain("/prompts/resoudre-des-conflits-de-merge");
    expect(routes.some((route) => route.includes("_template"))).toBe(false);
    expect(routes.some((route) => route.includes("config"))).toBe(false);
  });
});

describe("detail view metadata & full un-truncated body", () => {
  it("preserves full un-truncated rawContent and extracts unique valid Fields outside code blocks", () => {
    const longBody = [
      "Analyse {{cible}} en profondeur avant de toucher au code.",
      "Vérifie les impacts sur {{cible}} et sur {{module_secondaire}}.",
      "Exemple inline à ignorer : `{{inline_ignore}}`.",
      "```ts",
      "const template = '{{fenced_ignore}}';",
      "```",
      "Rédige ensuite une synthèse complète avec les risques, les tests et les étapes de validation pour garantir qu'aucune troncature ne coupe la fin du Prompt dans la vue détail.",
    ].join("\n");

    const catalog = buildCatalog(
      [
        {
          stem: "prompt-detail-long",
          title: "Prompt détail long",
          category: "lecture",
          usageNote: "Valide l'affichage intégral dans la vue détail.",
          tags: ["essentiel", "sans-modif"],
          contextTags: ["synthese", "walkthrough", "deep-dive"],
          rawbody: `---\ntitle: "Prompt détail long"\n---\n${longBody}`,
        },
      ],
      SAMPLE_CONFIG,
    );

    const prompt = findPromptById(catalog, "prompt-detail-long");
    expect(prompt).toBeDefined();
    expect(prompt!.isTruncated).toBe(true);
    expect(prompt!.previewText.length).toBeLessThan(longBody.length);
    expect(prompt!.rawContent).toBe(longBody);
    expect(getCopyPayload(prompt!)).toBe(longBody);
    expect(prompt!.contextTags).toEqual([
      "synthese",
      "walkthrough",
      "deep-dive",
    ]);
    expect(prompt!.fields).toEqual(["cible", "module_secondaire"]);
  });
});
