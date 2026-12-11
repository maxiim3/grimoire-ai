import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  CatalogBucketSchema,
  CatalogIndexSchema,
  CatalogManifestSchema,
  PromptSummarySchema,
} from "../app/domain/catalog-schema";
import {
  compileCatalogFromDir,
  DEFAULT_BUCKET_SIZE,
  fnv1a32,
  MAX_BUCKET_SIZE,
  MIN_BUCKET_SIZE,
  writeCatalogArtifacts,
} from "../app/infrastructure/catalog-compiler";
import { extractRawMarkdownBody } from "../app/utils/catalog";

const REAL_PROMPTS_DIR = fileURLToPath(
  new URL("../../assets/prompts", import.meta.url),
);

const tempDirs: string[] = [];

function createTempDir(prefix = "grimoire-compiler-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createTempPromptsDir(files: Record<string, string>): string {
  const dir = createTempDir();
  for (const [name, content] of Object.entries(files)) {
    const fullPath = join(dir, name);
    mkdirSync(join(fullPath, ".."), { recursive: true });
    writeFileSync(fullPath, content, "utf8");
  }
  return dir;
}

const BASE_CONFIG = JSON.stringify(
  {
    categories: [
      { id: "debug", label: "Debug & Perf", order: 2 },
      { id: "decouverte", label: "Découverte", order: 1 },
    ],
    tags: [
      { id: "essentiel", label: "Essentiel" },
      { id: "sans-modif", label: "Sans modif" },
    ],
  },
  null,
  2,
);

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("compileCatalogFromDir", () => {
  it("compiles published prompts into manifest, dictionary-encoded index without rawContent, and buckets while excluding _* files", () => {
    const promptsDir = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "_template.md": `---
title: "Template interne"
category: "debug"
usageNote: "Ne doit jamais être publié"
---
Contenu interne`,
      "diagnostiquer-bug.md": `---
title: "Diagnostiquer un bug"
category: "debug"
usageNote: "Erreur reproductible avec stack trace"
tags:
  - essentiel
contextTags:
  - bug
  - stack-trace
---
Analyse le bug dans {{fichier}} sans toucher \`{{ignore_code}}\`.
Secret body marker: ONLY_IN_RAW_CONTENT_XYZ.`,
      "explorer-repo.md": `---
title: "Explorer un dépôt"
category: "decouverte"
usageNote: "Découvrir une codebase inconnue"
tags:
  - sans-modif
contextTags:
  - onboarding
---
Cartographie le dépôt {{repo}}.`,
    });

    const compiled = compileCatalogFromDir(promptsDir);

    expect(CatalogManifestSchema.parse(compiled.manifest)).toEqual(
      compiled.manifest,
    );
    expect(CatalogIndexSchema.parse(compiled.index)).toEqual(compiled.index);
    expect(compiled.manifest.schemaVersion).toBe(1);
    expect(compiled.manifest.promptCount).toBe(2);
    expect(compiled.manifest.bucketCount).toBe(1);
    expect(compiled.manifest.indexFile).toMatch(
      /^catalog-index\.[a-f0-9]{12}\.json$/,
    );
    expect(compiled.manifest.buckets[0]?.file).toMatch(
      /^chunks\/bucket-0\.[a-f0-9]{12}\.json$/,
    );

    expect(compiled.index.categories.map((c) => c.id)).toEqual([
      "decouverte",
      "debug",
    ]);
    expect(compiled.index.prompts.map((p) => p.id)).toEqual([
      "explorer-repo",
      "diagnostiquer-bug",
    ]);

    const bugSummary = compiled.index.prompts[1]!;
    expect(bugSummary.categoryIdx).toBe(1);
    expect(bugSummary.tagIdxs).toEqual([0]);
    expect(bugSummary.bucketId).toBe(0);
    expect(bugSummary.fields).toEqual(["fichier"]);
    expect("rawContent" in bugSummary).toBe(false);
    expect(bugSummary.searchTitle).toBe("diagnostiquer un bug");
    expect(bugSummary.searchText).toContain("diagnostiquer un bug");
    expect(bugSummary.searchText).toContain("stack trace");
    expect(bugSummary.searchText).toContain("essentiel");
    expect(bugSummary.searchText).toContain("fichier");
    expect(bugSummary.searchText).not.toContain("only_in_raw_content_xyz");

    const bucket0 = compiled.buckets[0]!;
    expect(CatalogBucketSchema.parse(bucket0.data)).toEqual(bucket0.data);
    const bugDoc = bucket0.data.documents.find(
      (d) => d.id === "diagnostiquer-bug",
    );
    expect(bugDoc?.rawContent).toContain("ONLY_IN_RAW_CONTENT_XYZ");
    expect(bugDoc?.previewText.length).toBeGreaterThan(0);
    expect(bugDoc?.isTruncated).toBe(false);
  });

  it("produces deterministic buildId and content hashes across identical runs", () => {
    const promptsDir = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "alpha.md": `---
title: "Alpha"
category: "decouverte"
usageNote: "Note alpha"
---
Corps alpha`,
      "beta.md": `---
title: "Beta"
category: "debug"
usageNote: "Note beta"
---
Corps beta`,
    });

    const first = compileCatalogFromDir(promptsDir);
    const second = compileCatalogFromDir(promptsDir);

    expect(first.manifest.buildId).toBe(second.manifest.buildId);
    expect(first.manifestJson).toBe(second.manifestJson);
    expect(first.indexFile).toBe(second.indexFile);
    expect(first.indexJson).toBe(second.indexJson);
    expect(first.buckets.map((b) => b.file)).toEqual(
      second.buckets.map((b) => b.file),
    );
  });

  it("partitions prompts deterministically by fnv1a32(id) % bucketCount within 50-100 default range and avoids cascading bucket shifts", () => {
    expect(DEFAULT_BUCKET_SIZE).toBeGreaterThanOrEqual(MIN_BUCKET_SIZE);
    expect(DEFAULT_BUCKET_SIZE).toBeLessThanOrEqual(MAX_BUCKET_SIZE);

    const files: Record<string, string> = { "config.json": BASE_CONFIG };
    for (let i = 1; i <= 130; i++) {
      const padded = String(i).padStart(3, "0");
      files[`prompt-${padded}.md`] = `---
title: "Prompt ${padded}"
category: "decouverte"
usageNote: "Usage ${padded}"
---
Contenu du prompt ${padded}.`;
    }

    const promptsDir = createTempPromptsDir(files);
    const compiled = compileCatalogFromDir(promptsDir);
    const expectedBucketCount = Math.max(
      1,
      Math.ceil(130 / DEFAULT_BUCKET_SIZE),
    );

    expect(compiled.manifest.promptCount).toBe(130);
    expect(compiled.manifest.bucketCount).toBe(expectedBucketCount);

    const totalBucketedDocs = compiled.buckets.reduce(
      (sum, bucket) => sum + bucket.data.documents.length,
      0,
    );
    expect(totalBucketedDocs).toBe(130);

    // Hash-based distribution spreads single-category prompts across buckets
    for (const bucket of compiled.buckets) {
      expect(bucket.data.documents.length).toBeGreaterThan(30);
      expect(bucket.data.documents.length).toBeLessThan(100);
    }

    const bucketById = new Map(
      compiled.buckets.map((bucket) => [bucket.bucketId, bucket]),
    );
    const originalBucketAssignment = new Map<string, number>();

    for (const summary of compiled.index.prompts) {
      const expectedBucketId = fnv1a32(summary.id) % expectedBucketCount;
      expect(summary.bucketId).toBe(expectedBucketId);
      originalBucketAssignment.set(summary.id, summary.bucketId);

      const bucket = bucketById.get(summary.bucketId);
      expect(bucket).toBeDefined();
      expect(bucket!.data.documents.some((doc) => doc.id === summary.id)).toBe(
        true,
      );
    }

    // Adding a prompt that keeps bucketCount unchanged does not shift any existing prompt's bucketId
    writeFileSync(
      join(promptsDir, "aaa-nouveau-prompt.md"),
      `---
title: "AAA Nouveau"
category: "decouverte"
usageNote: "Inséré en tête de tri"
---
Contenu inséré.`,
      "utf8",
    );
    const afterInsert = compileCatalogFromDir(promptsDir);
    expect(afterInsert.manifest.bucketCount).toBe(expectedBucketCount);
    for (const summary of afterInsert.index.prompts) {
      const prevBucket = originalBucketAssignment.get(summary.id);
      if (prevBucket !== undefined) {
        expect(summary.bucketId).toBe(prevBucket);
      }
    }
  });

  it("rejects invalid frontmatter, unknown category/tag, empty body, or rawContent in PromptSummary", () => {
    const missingUsageNote = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "bad.md": `---
title: "Sans usageNote"
category: "debug"
---
Corps`,
    });
    expect(() => compileCatalogFromDir(missingUsageNote)).toThrow();

    const unknownCategory = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "bad.md": `---
title: "Mauvaise cat"
category: "inconnue"
usageNote: "Test"
---
Corps`,
    });
    expect(() => compileCatalogFromDir(unknownCategory)).toThrow(
      /Unknown category "inconnue"/,
    );

    const unknownTag = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "bad.md": `---
title: "Mauvais tag"
category: "debug"
usageNote: "Test"
tags:
  - inexistant
---
Corps`,
    });
    expect(() => compileCatalogFromDir(unknownTag)).toThrow(
      /Unknown tag "inexistant"/,
    );

    const emptyBody = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "bad.md": `---
title: "Vide"
category: "debug"
usageNote: "Test"
---
   `,
    });
    expect(() => compileCatalogFromDir(emptyBody)).toThrow(
      /Empty Markdown body/,
    );

    expect(() =>
      PromptSummarySchema.parse({
        id: "alpha",
        title: "Alpha",
        categoryIdx: 0,
        usageNote: "Note",
        tagIdxs: [],
        contextTags: [],
        fields: [],
        bucketId: 0,
        searchTitle: "alpha",
        searchText: "alpha note",
        rawContent: "forbidden",
      }),
    ).toThrow();
  });

  it("writes artifacts to disk and removes stale hashed files on subsequent writes", () => {
    const promptsDir = createTempPromptsDir({
      "config.json": BASE_CONFIG,
      "alpha.md": `---
title: "Alpha"
category: "decouverte"
usageNote: "Note alpha"
---
Corps v1`,
    });
    const outDir = createTempDir("grimoire-out-");

    const v1 = compileCatalogFromDir(promptsDir);
    writeCatalogArtifacts(outDir, v1);

    expect(existsSync(join(outDir, "catalog-manifest.json"))).toBe(true);
    expect(existsSync(join(outDir, v1.indexFile))).toBe(true);
    expect(existsSync(join(outDir, v1.buckets[0]!.file))).toBe(true);

    writeFileSync(
      join(promptsDir, "alpha.md"),
      `---
title: "Alpha"
category: "decouverte"
usageNote: "Note alpha"
---
Corps v2`,
      "utf8",
    );

    const v2 = compileCatalogFromDir(promptsDir);
    writeCatalogArtifacts(outDir, v2);

    expect(v2.indexFile).not.toBe(v1.indexFile);
    expect(existsSync(join(outDir, v1.indexFile))).toBe(false);
    expect(existsSync(join(outDir, v2.indexFile))).toBe(true);
    expect(readdirSync(join(outDir, "chunks"))).toHaveLength(1);
  });

  it("compiles all real ../assets/prompts with strict schema parity and zero _template leakage", () => {
    const mdFiles = readdirSync(REAL_PROMPTS_DIR)
      .filter((name) => name.endsWith(".md"))
      .sort();
    const publishedFiles = mdFiles.filter((name) => !name.startsWith("_"));

    const compiled = compileCatalogFromDir(REAL_PROMPTS_DIR);

    expect(compiled.manifest.promptCount).toBe(publishedFiles.length);
    expect(compiled.index.categories).toHaveLength(11);
    expect(compiled.index.tags).toHaveLength(3);
    expect(compiled.index.prompts.some((p) => p.id.startsWith("_"))).toBe(
      false,
    );
    expect(compiled.indexJson).not.toContain("_template");
    expect(compiled.indexJson).not.toContain('"rawContent"');

    const allDocs = compiled.buckets.flatMap((b) => b.data.documents);
    expect(allDocs).toHaveLength(publishedFiles.length);

    const longPrompt = allDocs.find(
      (d) => d.id === "format-de-lecture-des-plans",
    );
    expect(longPrompt).toBeDefined();
    expect(longPrompt!.isTruncated).toBe(true);

    const diskRaw = readFileSync(
      join(REAL_PROMPTS_DIR, "format-de-lecture-des-plans.md"),
      "utf8",
    );
    expect(longPrompt!.rawContent).toBe(extractRawMarkdownBody(diskRaw));
  });
});
