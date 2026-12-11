import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCatalog } from "../src/application/load-catalog";
import { getPromptFields } from "../src/application/render-prompt";
import { searchCatalogPrompts } from "../src/application/search-prompts";
import { findMalformedFieldTokens } from "../src/domain/fields";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";

const EMBEDDED_PROMPTS_DIR = path.resolve(process.cwd(), "assets/prompts");

const EXPECTED_CATEGORY_COUNTS: Readonly<Record<string, number>> = {
  decouverte: 4,
  cadrage: 6,
  planification: 8,
  lecture: 9,
  implementation: 6,
  refactoring: 2,
  tests: 4,
  debug: 5,
  relecture: 6,
  contexte: 4,
  automatisation: 6,
};

const RESIDUAL_HTML_ENTITY_PATTERN =
  /&(?:#x[0-9a-fA-F]+|#[0-9]+|quot|lt|gt|amp);/;

describe("Embedded repository catalog (60 Prompts)", () => {
  it("loads and validates all 60 embedded Prompts across 11 SDLC Categories with contextTags, without keyword, and zero residual {cursor}", async () => {
    const catalog = await loadCatalog(
      new FilesystemCatalogSource(EMBEDDED_PROMPTS_DIR),
    );

    expect(catalog.config.categories).toHaveLength(11);
    expect(catalog.config.tags.map((tag) => tag.id)).toEqual([
      "essentiel",
      "sans-modif",
      "session-neuve",
    ]);
    expect(catalog.prompts).toHaveLength(60);

    const categoryCounts: Record<string, number> = {};
    const allowedCategories = new Set(
      catalog.config.categories.map((category) => category.id),
    );
    const allowedTags = new Set(catalog.config.tags.map((tag) => tag.id));
    let promptsWithFieldsCount = 0;

    for (const prompt of catalog.prompts) {
      expect(prompt.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

      expect(allowedCategories.has(prompt.category)).toBe(true);
      categoryCounts[prompt.category] =
        (categoryCounts[prompt.category] ?? 0) + 1;

      for (const tag of prompt.tags) {
        expect(allowedTags.has(tag)).toBe(true);
      }

      expect(prompt.contextTags.length).toBeGreaterThanOrEqual(3);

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

      // Every {{...}} token outside Markdown code blocks must be a valid Field (no malformed tokens)
      expect(findMalformedFieldTokens(prompt.content)).toEqual([]);

      const fields = getPromptFields(prompt);
      for (const field of fields) {
        expect(field).toMatch(/^[a-z][a-z0-9_-]*$/);
      }
      if (fields.length > 0) {
        promptsWithFieldsCount++;
      }
    }

    expect(categoryCounts).toEqual(EXPECTED_CATEGORY_COUNTS);
    expect(promptsWithFieldsCount).toBe(18);

    // Ensure no embedded prompt file retains a legacy `keyword:` frontmatter field
    const entries = await readdir(EMBEDDED_PROMPTS_DIR);
    for (const filename of entries) {
      if (!filename.endsWith(".md")) {
        continue;
      }
      const raw = await readFile(
        path.join(EMBEDDED_PROMPTS_DIR, filename),
        "utf8",
      );
      const frontmatter = raw.split("---")[1] ?? "";
      expect(frontmatter).not.toMatch(/^\s*keyword\s*:/m);
    }
  });

  it("finds each of the 8 new AIDD / Matt Pocock Prompts via English jargon queries", async () => {
    const catalog = await loadCatalog(
      new FilesystemCatalogSource(EMBEDDED_PROMPTS_DIR),
    );

    const expectedMatches: ReadonlyArray<readonly [string, string]> = [
      ["deep-module", "concevoir-des-modules-profonds"],
      ["throwaway", "prototype-jetable"],
      ["tracer-bullet", "decouper-en-tranches-verticales"],
      ["write-prd", "synthetiser-en-spec"],
      ["stakeholder", "questionnaire-pour-un-tiers"],
      ["plain-language", "stop-et-reformule-simplement"],
      ["primary-sources", "enquete-sources-primaires"],
      ["ubiquitous-language", "aligner-glossaire-et-code"],
    ];

    for (const [query, expectedPromptId] of expectedMatches) {
      const results = searchCatalogPrompts(catalog, { query });
      expect(results.map((prompt) => prompt.id)).toContain(expectedPromptId);
    }
  });

  it("finds enriched existing French Prompts via common English AI-engineering jargon queries", async () => {
    const catalog = await loadCatalog(
      new FilesystemCatalogSource(EMBEDDED_PROMPTS_DIR),
    );

    const expectedMatches: ReadonlyArray<readonly [string, string]> = [
      ["spawn", "code-review-contre-la-spec"],
      ["subagent", "code-review-contre-la-spec"],
      ["step-by-step", "revue-point-par-point"],
      ["step by step", "revue-point-par-point"],
      ["root-cause", "debug-par-la-cause-racine"],
      ["tracer-bullet", "decouper-en-tranches-verticales"],
      ["handoff", "passation-de-contexte"],
      ["retro", "retro-de-session"],
      ["grill", "spec-par-interview"],
      ["dry-run", "garde-fou-avant-action"],
      ["vertical-slice", "tests-d-abord"],
      ["red-green-refactor", "tests-d-abord"],
      ["pr-description", "description-de-pr"],
      ["merge-conflict", "resoudre-des-conflits-de-merge"],
      ["diff-review", "audit-et-nettoyage-de-diff"],
      ["diff-cleanup", "audit-et-nettoyage-de-diff"],
    ];

    for (const [query, expectedPromptId] of expectedMatches) {
      const results = searchCatalogPrompts(catalog, { query });
      expect(
        results.map((prompt) => prompt.id),
        `Expected query "${query}" to match Prompt "${expectedPromptId}"`,
      ).toContain(expectedPromptId);
    }
  });
});
