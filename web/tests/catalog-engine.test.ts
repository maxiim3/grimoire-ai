import { describe, expect, it, vi } from "vitest";
import {
  CatalogEngine,
  createCatalogEngine,
} from "../app/application/catalog-engine";
import {
  CATALOG_SCHEMA_VERSION,
  type CatalogBucket,
  type CatalogCategoryRecord,
  type CatalogIndex,
  type CatalogManifest,
  type CatalogTagRecord,
  type PromptDocument,
  type PromptSummary,
} from "../app/domain/catalog-schema";
import {
  ArtifactStoreError,
  createInMemoryArtifactStore,
  type InMemoryArtifactDataset,
} from "../app/infrastructure/artifact-store";
import {
  normalizeSearchParts,
  normalizeSearchText,
} from "../app/domain/normalize";
import { createInMemoryClipboardAdapter } from "../app/infrastructure/clipboard-adapter";

const CATEGORIES: readonly CatalogCategoryRecord[] = [
  { id: "decouverte", label: "Découverte", order: 1 },
  { id: "planification", label: "Plan & Archi", order: 3 },
  { id: "debug", label: "Debug & Perf", order: 8 },
  { id: "contexte", label: "Session & Contexte", order: 10 },
];

const TAGS: readonly CatalogTagRecord[] = [
  { id: "essentiel", label: "Essentiel" },
  { id: "sans-modif", label: "Sans modif" },
  { id: "session-neuve", label: "Session neuve" },
];

interface SeedPrompt {
  id: string;
  title: string;
  categoryId: string;
  usageNote: string;
  tagIds?: string[];
  contextTags?: string[];
  fields?: string[];
  bucketId: number;
  rawContent: string;
}

function buildDataset(
  buildId: string,
  seeds: readonly SeedPrompt[],
): InMemoryArtifactDataset {
  const catIndex = new Map(CATEGORIES.map((c, idx) => [c.id, idx]));
  const tagIndex = new Map(TAGS.map((t, idx) => [t.id, idx]));

  const prompts: PromptSummary[] = [];
  const docsByBucket = new Map<number, PromptDocument[]>();

  for (const seed of seeds) {
    const categoryIdx = catIndex.get(seed.categoryId) ?? 0;
    const tagIdxs = (seed.tagIds ?? []).map((id) => tagIndex.get(id) ?? 0);
    const tagSearchParts = tagIdxs.flatMap((idx) => [
      TAGS[idx]!.id,
      TAGS[idx]!.label,
    ]);
    const fields = seed.fields ?? [];
    const contextTags = seed.contextTags ?? [];

    prompts.push({
      id: seed.id,
      title: seed.title,
      categoryIdx,
      usageNote: seed.usageNote,
      tagIdxs,
      contextTags,
      fields,
      bucketId: seed.bucketId,
      searchTitle: normalizeSearchText(seed.title),
      searchText: normalizeSearchParts([
        seed.title,
        seed.usageNote,
        ...contextTags,
        ...tagSearchParts,
        ...fields,
      ]),
    });

    const bucketDocs = docsByBucket.get(seed.bucketId) ?? [];
    bucketDocs.push({
      id: seed.id,
      rawContent: seed.rawContent,
      previewText: seed.rawContent.slice(0, 120),
      isTruncated: seed.rawContent.length > 120,
    });
    docsByBucket.set(seed.bucketId, bucketDocs);
  }

  const indexFile = `catalog-index.${buildId}.json`;
  const index: CatalogIndex = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    buildId,
    categories: [...CATEGORIES],
    tags: [...TAGS],
    prompts,
  };

  const buckets = new Map<string, CatalogBucket>();
  const manifestBuckets: CatalogManifest["buckets"] = [];

  for (const [bucketId, documents] of [...docsByBucket.entries()].sort(
    (a, b) => a[0] - b[0],
  )) {
    const file = `chunks/bucket-${bucketId}.${buildId}.json`;
    manifestBuckets.push({ bucketId, file, count: documents.length });
    buckets.set(file, {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      buildId,
      bucketId,
      documents,
    });
  }

  const manifest: CatalogManifest = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    buildId,
    promptCount: prompts.length,
    indexFile,
    bucketCount: manifestBuckets.length,
    buckets: manifestBuckets,
  };

  return { manifest, index, buckets };
}

const SAMPLE_SEEDS: readonly SeedPrompt[] = [
  {
    id: "tranches-verticales",
    title: "Découper en tranches verticales",
    categoryId: "planification",
    usageNote: "Plan ou spec à livrer incrémentalement.",
    tagIds: ["essentiel", "sans-modif"],
    contextTags: ["tracer-bullet", "vertical-slice", "roadmap", "decoupage"],
    fields: ["objectif"],
    bucketId: 0,
    rawContent:
      "Découpe {{objectif}} en tranches verticales. Ne touche pas `{{ignore_inline}}`.",
  },
  {
    id: "debug-par-la-cause-racine",
    title: "Debug par la cause racine",
    categoryId: "debug",
    usageNote: "Bug reproductible à isoler avant correctif.",
    tagIds: ["essentiel"],
    contextTags: ["bug", "root-cause", "stack-trace", "diagnostic"],
    fields: ["cible"],
    bucketId: 0,
    rawContent:
      "Prouve la cause racine sur {{cible}} avant de patcher. ONLY_IN_BODY_SECRET.",
  },
  {
    id: "passation-de-contexte",
    title: "Passation de contexte",
    categoryId: "contexte",
    usageNote: "Fin de session ou changement de fenêtre de contexte.",
    tagIds: ["session-neuve"],
    contextTags: ["handoff", "clear", "relais", "reprise"],
    fields: ["nom_note"],
    bucketId: 1,
    rawContent:
      "Résume l'état exact dans docs/notes/{{nom_note}}.md.\n```ts\nconst raw = '{{fenced_ignore}}';\n```",
  },
];

describe("CatalogEngine — search, scoring, filters, facets & pagination", () => {
  it("matches case-, accent-, and hyphen-insensitively across indexed fields while excluding rawContent", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("build-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    // Accent-stripped title
    expect((await engine.query({ query: "DECOUPER" })).items.map((p) => p.id)).toEqual([
      "tranches-verticales",
    ]);

    // Accent-stripped usageNote
    expect((await engine.query({ query: "fenetre" })).items.map((p) => p.id)).toEqual([
      "passation-de-contexte",
    ]);

    // Hyphenated and space-separated contextTags
    expect((await engine.query({ query: "root-cause" })).items.map((p) => p.id)).toEqual([
      "debug-par-la-cause-racine",
    ]);
    expect((await engine.query({ query: "root cause" })).items.map((p) => p.id)).toEqual([
      "debug-par-la-cause-racine",
    ]);
    expect((await engine.query({ query: "tracer bullet" })).items.map((p) => p.id)).toEqual([
      "tranches-verticales",
    ]);

    // Field name match
    expect((await engine.query({ query: "nom_note" })).items.map((p) => p.id)).toEqual([
      "passation-de-contexte",
    ]);

    // rawContent-only text MUST NOT match (non-rawContent index scope)
    expect((await engine.query({ query: "ONLY_IN_BODY_SECRET" })).items).toEqual([]);

    // Multi-token AND logic
    expect((await engine.query({ query: "bug diagnostic" })).items.map((p) => p.id)).toEqual([
      "debug-par-la-cause-racine",
    ]);
    expect((await engine.query({ query: "bug handoff" })).items).toEqual([]);

    // Blank query preserves catalog order & never loads any bucket
    const all = await engine.query({ query: "   " });
    expect(all.items.map((p) => p.id)).toEqual([
      "tranches-verticales",
      "debug-par-la-cause-racine",
      "passation-de-contexte",
    ]);
    expect(store.stats.bucketLoads).toBe(0);
  });

  it("ranks matches deterministically: title > contextTags > usageNote > tags/fields", async () => {
    const scoringSeeds: SeedPrompt[] = [
      {
        id: "match-field",
        title: "Alpha",
        categoryId: "decouverte",
        usageNote: "Note neutre",
        fields: ["audit"],
        bucketId: 0,
        rawContent: "Corps {{audit}}",
      },
      {
        id: "match-usage-note",
        title: "Beta",
        categoryId: "decouverte",
        usageNote: "Pour lancer un audit complet",
        bucketId: 0,
        rawContent: "Corps",
      },
      {
        id: "match-context-tag",
        title: "Gamma",
        categoryId: "decouverte",
        usageNote: "Note neutre",
        contextTags: ["audit"],
        bucketId: 0,
        rawContent: "Corps",
      },
      {
        id: "match-title",
        title: "Audit de sécurité",
        categoryId: "decouverte",
        usageNote: "Note neutre",
        bucketId: 0,
        rawContent: "Corps",
      },
    ];

    const store = createInMemoryArtifactStore(
      buildDataset("score-v1", scoringSeeds),
    );
    const engine = createCatalogEngine({ store });

    const page = await engine.query({ query: "audit" });
    expect(page.items.map((p) => p.id)).toEqual([
      "match-title",
      "match-context-tag",
      "match-usage-note",
      "match-field",
    ]);
  });

  it("applies combined Category + Tag (AND) + query filters and computes accurate facetCounts", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("facets-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    const unfiltered = await engine.query();
    expect(unfiltered.total).toBe(3);
    expect(unfiltered.totalCatalogCount).toBe(3);
    expect(unfiltered.facetCounts.categories).toEqual({
      decouverte: 0,
      planification: 1,
      debug: 1,
      contexte: 1,
    });
    expect(unfiltered.facetCounts.tags).toEqual({
      essentiel: 2,
      "sans-modif": 1,
      "session-neuve": 1,
    });

    // Filtering by category keeps category facet counts for sibling switching,
    // while narrowing tag facet counts to that category
    const byCategory = await engine.query({ categoryId: "planification" });
    expect(byCategory.items.map((p) => p.id)).toEqual(["tranches-verticales"]);
    expect(byCategory.facetCounts.categories.debug).toBe(1);
    expect(byCategory.facetCounts.tags).toEqual({
      essentiel: 1,
      "sans-modif": 1,
      "session-neuve": 0,
    });

    // Combined multiple tags (AND)
    const multiTag = await engine.query({
      tagIds: ["essentiel", "sans-modif"],
    });
    expect(multiTag.items.map((p) => p.id)).toEqual(["tranches-verticales"]);
    expect(multiTag.facetCounts.categories.planification).toBe(1);
    expect(multiTag.facetCounts.categories.debug).toBe(0);
  });

  it("paginates results with opaque cursor and handles invalid cursors safely", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("page-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    const page1 = await engine.query({ limit: 2 });
    expect(page1.items.map((p) => p.id)).toEqual([
      "tranches-verticales",
      "debug-par-la-cause-racine",
    ]);
    expect(page1.total).toBe(3);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = await engine.query({ limit: 2, cursor: page1.nextCursor });
    expect(page2.items.map((p) => p.id)).toEqual(["passation-de-contexte"]);
    expect(page2.nextCursor).toBeNull();

    // Invalid cursor falls back to start
    const fallback = await engine.query({ limit: 2, cursor: "not-a-number" });
    expect(fallback.items.map((p) => p.id)).toEqual([
      "tranches-verticales",
      "debug-par-la-cause-racine",
    ]);
  });

  it("loads catalog state without calling String.prototype.normalize (NFD-free loadState)", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("nfd-free-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    const normalizeSpy = vi.spyOn(String.prototype, "normalize");
    try {
      const page = await engine.query();
      expect(page.total).toBe(3);
      expect(normalizeSpy).not.toHaveBeenCalled();
    } finally {
      normalizeSpy.mockRestore();
    }
  });
});

describe("CatalogEngine — lazy getPrompt, caching, validation & failure modes", () => {
  it("lazy-loads only the target bucket, caches it in memory, and rejects invalid/draft/XSS IDs without loading buckets", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("lazy-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    // Invalid / draft / XSS IDs return null without loading any bucket
    expect(await engine.getPrompt("_template")).toBeNull();
    expect(await engine.getPrompt("")).toBeNull();
    expect(await engine.getPrompt("../secret")).toBeNull();
    expect(await engine.getPrompt("<script>alert(1)</script>")).toBeNull();
    expect(await engine.getPrompt("does-not-exist")).toBeNull();
    expect(store.stats.bucketLoads).toBe(0);

    // First load fetches only bucket 1
    const doc1 = await engine.getPrompt("passation-de-contexte");
    expect(doc1).not.toBeNull();
    expect(doc1!.rawContent).toContain("{{nom_note}}");
    expect(store.stats.bucketLoads).toBe(1);
    expect(store.stats.loadedBucketFiles).toEqual([
      "chunks/bucket-1.lazy-v1.json",
    ]);

    // Second call for same prompt hits bucket cache (0 extra loads)
    const doc1Again = await engine.getPrompt("passation-de-contexte");
    expect(doc1Again?.id).toBe("passation-de-contexte");
    expect(store.stats.bucketLoads).toBe(1);

    // Loading a prompt in bucket 0 fetches bucket 0, then another prompt in bucket 0 hits cache
    const doc0a = await engine.getPrompt("tranches-verticales");
    const doc0b = await engine.getPrompt("debug-par-la-cause-racine");
    expect(doc0a?.id).toBe("tranches-verticales");
    expect(doc0b?.id).toBe("debug-par-la-cause-racine");
    expect(store.stats.bucketLoads).toBe(2);
  });

  it("surfaces offline and network errors from ArtifactStore cleanly", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("err-v1", SAMPLE_SEEDS),
    );
    const engine = new CatalogEngine(store);

    store.setFailureMode("offline");
    await expect(engine.query()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ArtifactStoreError && err.code === "OFFLINE",
    );

    store.setFailureMode("network");
    await expect(engine.query()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ArtifactStoreError && err.code === "NETWORK_ERROR",
    );

    // Recovery once network is back
    store.setFailureMode(null);
    const page = await engine.query();
    expect(page.total).toBe(3);
  });

  it("invalidates cache and reloads manifest + index when a bucket is stale (buildId mismatch or 404 after deploy)", async () => {
    const v1 = buildDataset("build-v1", SAMPLE_SEEDS);
    const v2Seeds = SAMPLE_SEEDS.map((s) =>
      s.id === "passation-de-contexte"
        ? { ...s, rawContent: "Version 2 du prompt de passation {{nom_note}}." }
        : s,
    );
    const v2 = buildDataset("build-v2", v2Seeds);

    const store = createInMemoryArtifactStore(v1);
    const engine = createCatalogEngine({ store });

    // Load v1 index via query()
    const initialPage = await engine.query();
    expect(initialPage.buildId).toBe("build-v1");
    expect(store.stats.manifestLoads).toBe(1);

    // Simulate a new deploy replacing v1 artifacts with v2 artifacts
    store.replaceDataset(v2);

    // getPrompt tries old v1 bucket file -> gets NOT_FOUND -> invalidates cache -> reloads v2 manifest/index -> loads v2 bucket!
    const refreshedPrompt = await engine.getPrompt("passation-de-contexte");
    expect(refreshedPrompt).not.toBeNull();
    expect(refreshedPrompt!.rawContent).toBe(
      "Version 2 du prompt de passation {{nom_note}}.",
    );
    expect(store.stats.manifestLoads).toBe(2);
    expect((await engine.query()).buildId).toBe("build-v2");
  });

  it("invalidates cache and reloads when a loaded bucket carries a mismatched buildId", async () => {
    const v1 = buildDataset("build-v1", SAMPLE_SEEDS);
    const v2 = buildDataset("build-v2", SAMPLE_SEEDS);

    // Custom store that returns a stale buildId bucket on the first loadBucket call,
    // then serves v2 after manifest reload
    let bucketCalls = 0;
    let manifestCalls = 0;
    const customStore = {
      async loadManifest() {
        manifestCalls++;
        return manifestCalls === 1 ? v1.manifest : v2.manifest;
      },
      async loadIndex(indexFile: string) {
        return indexFile === v1.manifest.indexFile ? v1.index : v2.index;
      },
      async loadBucket(bucketFile: string) {
        bucketCalls++;
        if (bucketCalls === 1) {
          const original = v1.buckets.get(bucketFile)!;
          return { ...original, buildId: "stale-old-build" };
        }
        return v2.buckets.get(bucketFile)!;
      },
    };

    const engine = createCatalogEngine({ store: customStore });
    await engine.query();
    expect(manifestCalls).toBe(1);

    const prompt = await engine.getPrompt("tranches-verticales");
    expect(prompt).not.toBeNull();
    expect(manifestCalls).toBe(2);
    expect(bucketCalls).toBe(2);
    expect((await engine.query()).buildId).toBe("build-v2");
  });
});

describe("CatalogEngine.prepareCopy & ClipboardPort", () => {
  it("substitutes filled Fields, skips Markdown code blocks, reports unfilledFields, and copies via ClipboardPort fake", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("copy-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });
    const clipboard = createInMemoryClipboardAdapter();

    const doc = {
      rawContent:
        "Analyse {{cible}} pour {{objectif}}.\nInline: `{{cible}}`.\n```ts\nconst x = '{{objectif}}';\n```",
    };

    // Partial fill: cible filled, objectif left blank
    const prepared = engine.prepareCopy(doc, { cible: "src/engine.ts" });
    expect(prepared.text).toBe(
      "Analyse src/engine.ts pour {{objectif}}.\nInline: `{{cible}}`.\n```ts\nconst x = '{{objectif}}';\n```",
    );
    expect(prepared.unfilledFields).toEqual(["objectif"]);
    expect(prepared.segments.some((s) => s.kind === "code")).toBe(true);
    expect(
      prepared.segments.some(
        (s) => s.kind === "field" && s.name === "cible" && s.isFilled,
      ),
    ).toBe(true);
    expect(
      prepared.segments.some(
        (s) => s.kind === "field" && s.name === "objectif" && !s.isFilled,
      ),
    ).toBe(true);

    // Copy succeeds and preserves unfilled {{objectif}}
    const copyResult = await clipboard.writeText(prepared.text);
    expect(copyResult.ok).toBe(true);
    expect(clipboard.lastCopied).toBe(prepared.text);

    // Clipboard failure handled cleanly
    clipboard.setFailNext(true, "Permission denied");
    const failedResult = await clipboard.writeText(prepared.text);
    expect(failedResult.ok).toBe(false);
    expect(failedResult.error).toBe("Permission denied");
  });
});

describe("CatalogEngine — favorites, frecency ranking & resilience", () => {
  const NOW = Date.UTC(2026, 3, 15, 12, 0, 0);
  const DAY_MS = 24 * 60 * 60 * 1000;

  it("without text query, ranks favorites first, then frecency descending, then catalog order", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("rank-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    // Catalog order: tranches-verticales (0), debug-par-la-cause-racine (1), passation-de-contexte (2)
    // passation-de-contexte is favorite (no frecency) -> should be 1st
    // debug-par-la-cause-racine has frecency -> should be 2nd
    // tranches-verticales has neither -> should be 3rd
    const page = await engine.query({
      favoriteIds: ["passation-de-contexte"],
      frecency: {
        "debug-par-la-cause-racine": { count: 2, lastUsedAt: NOW - DAY_MS },
      },
      now: NOW,
    });

    expect(page.items.map((p) => p.id)).toEqual([
      "passation-de-contexte",
      "debug-par-la-cause-racine",
      "tranches-verticales",
    ]);

    // Among multiple favorites, frecency breaks ties before catalog order
    const multiFavPage = await engine.query({
      favoriteIds: ["tranches-verticales", "passation-de-contexte"],
      frecency: {
        "passation-de-contexte": { count: 3, lastUsedAt: NOW },
        "tranches-verticales": { count: 1, lastUsedAt: NOW - 14 * DAY_MS },
      },
      now: NOW,
    });

    expect(multiFavPage.items.map((p) => p.id)).toEqual([
      "passation-de-contexte",
      "tranches-verticales",
      "debug-par-la-cause-racine",
    ]);
  });

  it("with text query, prioritizes search score, then frecency descending as tie-breaker, then catalog order", async () => {
    const tieSeeds: SeedPrompt[] = [
      {
        id: "audit-note-fav",
        title: "Alpha",
        categoryId: "decouverte",
        usageNote: "Lancer un audit rapide",
        bucketId: 0,
        rawContent: "Corps",
      },
      {
        id: "audit-title-cold",
        title: "Audit architecture",
        categoryId: "decouverte",
        usageNote: "Note neutre",
        bucketId: 0,
        rawContent: "Corps",
      },
      {
        id: "audit-title-hot",
        title: "Audit sécurité",
        categoryId: "decouverte",
        usageNote: "Note neutre",
        bucketId: 0,
        rawContent: "Corps",
      },
    ];

    const store = createInMemoryArtifactStore(
      buildDataset("search-frecency-v1", tieSeeds),
    );
    const engine = createCatalogEngine({ store });

    // audit-title-cold & audit-title-hot tie on search score (title match),
    // audit-note-fav has lower search score (usageNote match) even though it is a favorite & has high frecency.
    // Between the two title matches, audit-title-hot wins via frecency tie-breaker.
    const page = await engine.query({
      query: "audit",
      favoriteIds: ["audit-note-fav"],
      frecency: {
        "audit-note-fav": { count: 10, lastUsedAt: NOW },
        "audit-title-hot": { count: 2, lastUsedAt: NOW - DAY_MS },
      },
      now: NOW,
    });

    expect(page.items.map((p) => p.id)).toEqual([
      "audit-title-hot",
      "audit-title-cold",
      "audit-note-fav",
    ]);
  });

  it("filters results and facet counts when favoritesOnly is true", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("fav-filter-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    const page = await engine.query({
      favoriteIds: ["debug-par-la-cause-racine"],
      favoritesOnly: true,
    });

    expect(page.items.map((p) => p.id)).toEqual(["debug-par-la-cause-racine"]);
    expect(page.total).toBe(1);
    expect(page.totalCatalogCount).toBe(3);
    expect(page.facetCounts.categories).toEqual({
      decouverte: 0,
      planification: 0,
      debug: 1,
      contexte: 0,
    });
    expect(page.facetCounts.tags).toEqual({
      essentiel: 1,
      "sans-modif": 0,
      "session-neuve": 0,
    });

    // favoritesOnly with empty/omitted favoriteIds yields empty results
    const emptyPage = await engine.query({ favoritesOnly: true });
    expect(emptyPage.items).toEqual([]);
    expect(emptyPage.total).toBe(0);
  });

  it("ignores orphan IDs in favoriteIds and frecency without mutating inputs", async () => {
    const store = createInMemoryArtifactStore(
      buildDataset("orphan-v1", SAMPLE_SEEDS),
    );
    const engine = createCatalogEngine({ store });

    const favoriteIds = ["orphan-personal-prompt", "passation-de-contexte"];
    const frecency = {
      "orphan-personal-prompt": { count: 99, lastUsedAt: NOW },
      "deleted-prompt": { count: 12, lastUsedAt: NOW },
      "debug-par-la-cause-racine": { count: 1, lastUsedAt: NOW },
    };

    const page = await engine.query({
      favoriteIds,
      frecency,
      now: NOW,
    });

    expect(page.items.map((p) => p.id)).toEqual([
      "passation-de-contexte",
      "debug-par-la-cause-racine",
      "tranches-verticales",
    ]);

    // Inputs are never mutated or purged
    expect(favoriteIds).toEqual([
      "orphan-personal-prompt",
      "passation-de-contexte",
    ]);
    expect(Object.keys(frecency)).toEqual([
      "orphan-personal-prompt",
      "deleted-prompt",
      "debug-par-la-cause-racine",
    ]);

    // favoritesOnly with only orphan IDs returns empty cleanly
    const orphanOnlyPage = await engine.query({
      favoriteIds: ["orphan-personal-prompt"],
      favoritesOnly: true,
    });
    expect(orphanOnlyPage.items).toEqual([]);
    expect(orphanOnlyPage.total).toBe(0);
  });
});
