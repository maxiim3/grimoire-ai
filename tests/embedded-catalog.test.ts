import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCatalog } from "../src/application/load-catalog";
import { getPromptFields } from "../src/application/render-prompt";
import { findFieldOccurrences } from "../src/domain/fields";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";

const EMBEDDED_PROMPTS_DIR = path.resolve(process.cwd(), "assets/prompts");

const EXPECTED_CATEGORY_COUNTS: Readonly<Record<string, number>> = {
  lecture: 8,
  cadrage: 6,
  planification: 6,
  investigation: 6,
  construction: 10,
  relecture: 4,
  contexte: 4,
  automatisation: 6,
};

const RESIDUAL_HTML_ENTITY_PATTERN = /&(?:#x[0-9a-fA-F]+|#[0-9]+|quot|lt|gt|amp);/;

describe("Embedded repository catalog (50 initial Prompts)", () => {
  it("loads and validates all 50 embedded Prompts with complete frontmatter, unique Keywords, valid Categories and Tags, and zero residual {cursor}", async () => {
    const catalog = await loadCatalog(
      new FilesystemCatalogSource(EMBEDDED_PROMPTS_DIR),
    );

    expect(catalog.config.categories).toHaveLength(8);
    expect(catalog.config.tags.map((tag) => tag.id)).toEqual([
      "essentiel",
      "sans-modif",
      "session-neuve",
    ]);
    expect(catalog.prompts).toHaveLength(50);

    const categoryCounts: Record<string, number> = {};
    const seenKeywords = new Set<string>();
    const allowedCategories = new Set(
      catalog.config.categories.map((category) => category.id),
    );
    const allowedTags = new Set(catalog.config.tags.map((tag) => tag.id));
    let promptsWithFieldsCount = 0;

    for (const prompt of catalog.prompts) {
      expect(prompt.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(prompt.keyword).toMatch(/^::[a-z0-9-]+$/);
      expect(seenKeywords.has(prompt.keyword.toLowerCase())).toBe(false);
      seenKeywords.add(prompt.keyword.toLowerCase());

      expect(allowedCategories.has(prompt.category)).toBe(true);
      categoryCounts[prompt.category] =
        (categoryCounts[prompt.category] ?? 0) + 1;

      for (const tag of prompt.tags) {
        expect(allowedTags.has(tag)).toBe(true);
      }

      expect(prompt.title.trim().length).toBeGreaterThan(0);
      expect(prompt.usageNote.trim().length).toBeGreaterThan(0);
      expect(prompt.content.trim().length).toBeGreaterThan(0);

      // Zero residual {cursor} placeholder anywhere
      expect(prompt.content).not.toContain("{cursor}");
      expect(prompt.title).not.toContain("{cursor}");
      expect(prompt.usageNote).not.toContain("{cursor}");

      // Zero residual undecoded HTML entities
      expect(prompt.title).not.toMatch(RESIDUAL_HTML_ENTITY_PATTERN);
      expect(prompt.usageNote).not.toMatch(RESIDUAL_HTML_ENTITY_PATTERN);
      expect(prompt.content).not.toMatch(RESIDUAL_HTML_ENTITY_PATTERN);

      // Every {{...}} token in prompt content must be a valid extracted Field (no false positives or malformed tokens)
      const rawDoubleBraceTokens = prompt.content.match(/\{\{[^}]*\}\}/g) ?? [];
      const validOccurrences = findFieldOccurrences(prompt.content);
      expect(validOccurrences).toHaveLength(rawDoubleBraceTokens.length);

      const fields = getPromptFields(prompt);
      for (const field of fields) {
        expect(field).toMatch(/^[a-z][a-z0-9_-]*$/);
      }
      if (fields.length > 0) {
        promptsWithFieldsCount++;
      }
    }

    expect(categoryCounts).toEqual(EXPECTED_CATEGORY_COUNTS);
    expect(promptsWithFieldsCount).toBe(17);
  });
});
