import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { createCatalogEngine } from "../app/application/catalog-engine";
import {
  CATALOG_SCHEMA_VERSION,
  type CatalogBucket,
  type CatalogCategoryRecord,
  type CatalogIndex,
  type CatalogManifest,
  type CatalogTagRecord,
  type PromptSummary,
} from "../app/domain/catalog-schema";
import {
  createInMemoryArtifactStore,
  type InMemoryArtifactDataset,
} from "../app/infrastructure/artifact-store";
import {
  normalizeSearchParts,
  normalizeSearchText,
} from "../app/domain/normalize";

const CATEGORIES: readonly CatalogCategoryRecord[] = [
  { id: "decouverte", label: "Découverte", order: 1 },
  { id: "cadrage", label: "Cadrage", order: 2 },
  { id: "planification", label: "Plan & Archi", order: 3 },
  { id: "lecture", label: "Lecture", order: 4 },
  { id: "implementation", label: "Implémentation", order: 5 },
  { id: "refacto", label: "Refacto", order: 6 },
  { id: "tests", label: "Tests & QA", order: 7 },
  { id: "debug", label: "Debug & Perf", order: 8 },
  { id: "review", label: "Review & PR", order: 9 },
  { id: "contexte", label: "Session & Contexte", order: 10 },
  { id: "ci-ops", label: "CI & Agent Ops", order: 11 },
];

const TAGS: readonly CatalogTagRecord[] = [
  { id: "essentiel", label: "Essentiel" },
  { id: "sans-modif", label: "Sans modif" },
  { id: "session-neuve", label: "Session neuve" },
];

const TITLE_PREFIXES = [
  "Analyser la cause racine",
  "Découper en tranches verticales",
  "Auditer la sécurité et la performance",
  "Préparer une passation de contexte",
  "Refactorer un module profond",
  "Diagnostiquer une régression CI",
  "Cartographier l'impact architectural",
  "Vérifier la couverture de tests",
];

const CONTEXT_TAG_POOL = [
  "root-cause",
  "tracer-bullet",
  "vertical-slice",
  "handoff",
  "stack-trace",
  "ci-rouge",
  "deep-module",
  "onboarding",
  "securite",
  "performance",
  "tdd",
  "pr-review",
];

function createSyntheticDataset(count: number): InMemoryArtifactDataset {
  const buildId = `bench-${count}`;
  const prompts: PromptSummary[] = new Array(count);
  const bucketSize = 75;

  for (let i = 0; i < count; i++) {
    const categoryIdx = i % CATEGORIES.length;
    const tagIdxs: number[] = [];
    if (i % 2 === 0) tagIdxs.push(0);
    if (i % 3 === 0) tagIdxs.push(1);
    if (i % 5 === 0) tagIdxs.push(2);

    const prefix = TITLE_PREFIXES[i % TITLE_PREFIXES.length]!;
    const title = `${prefix} #${i + 1}`;
    const usageNote = `Utiliser quand un problème critique survient sur le module ${i % 100} avec vérification incrémentale.`;
    const contextTags = [
      CONTEXT_TAG_POOL[i % CONTEXT_TAG_POOL.length]!,
      CONTEXT_TAG_POOL[(i + 3) % CONTEXT_TAG_POOL.length]!,
      CONTEXT_TAG_POOL[(i + 7) % CONTEXT_TAG_POOL.length]!,
    ];
    const fields = i % 2 === 0 ? ["cible", "contexte"] : ["fichier"];
    const tagSearchParts = tagIdxs.flatMap((idx) => [
      TAGS[idx]!.id,
      TAGS[idx]!.label,
    ]);

    prompts[i] = {
      id: `prompt-${String(i + 1).padStart(5, "0")}`,
      title,
      categoryIdx,
      usageNote,
      tagIdxs,
      contextTags,
      fields,
      bucketId: Math.floor(i / bucketSize),
      searchTitle: normalizeSearchText(title),
      searchText: normalizeSearchParts([
        title,
        usageNote,
        ...contextTags,
        ...tagSearchParts,
        ...fields,
      ]),
    };
  }

  const indexFile = `catalog-index.${buildId}.json`;
  const index: CatalogIndex = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    buildId,
    categories: [...CATEGORIES],
    tags: [...TAGS],
    prompts,
  };

  const manifest: CatalogManifest = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    buildId,
    promptCount: count,
    indexFile,
    bucketCount: 0,
    buckets: [],
  };

  return {
    manifest,
    index,
    buckets: new Map<string, CatalogBucket>(),
  };
}

const BENCH_QUERIES = [
  { query: "cause racine" },
  { query: "DECOUPER tranches" },
  { query: "root-cause" },
  { query: "root cause" },
  { query: "securite performance" },
  { query: "passation contexte", categoryId: "contexte" },
  { query: "module 42", tagIds: ["essentiel"] },
  { query: "ci rouge", tagIds: ["essentiel", "sans-modif"] },
  { query: "tracer bullet", limit: 40 },
  { query: "inexistant-xyz-999" },
  { query: "", categoryId: "debug", tagIds: ["essentiel"] },
  { query: "audit", limit: 40, cursor: "40" },
];

async function runBenchmark(promptCount: number): Promise<number> {
  const store = createInMemoryArtifactStore(
    createSyntheticDataset(promptCount),
  );
  const engine = createCatalogEngine({ store });

  // Warmup: load index once + JIT warm queries
  await engine.query();
  for (const criteria of BENCH_QUERIES) {
    await engine.query(criteria);
  }

  const iterations = 3;
  const totalQueries = BENCH_QUERIES.length * iterations;
  const start = performance.now();

  for (let iter = 0; iter < iterations; iter++) {
    for (const criteria of BENCH_QUERIES) {
      const page = await engine.query(criteria);
      expect(page.totalCatalogCount).toBe(promptCount);
    }
  }

  const elapsedMs = performance.now() - start;
  return elapsedMs / totalQueries;
}

describe("CatalogEngine — scale benchmark (1k & 10k Prompts)", () => {
  it("averages well under 16 ms/query on 1,000 synthetic Prompts", async () => {
    const avgMs = await runBenchmark(1_000);
    console.info(
      `[bench] 1,000 Prompts avg query time: ${avgMs.toFixed(2)} ms`,
    );
    expect(avgMs).toBeLessThan(16);
  });

  it("averages under 16 ms/query on 10,000 synthetic Prompts", async () => {
    const avgMs = await runBenchmark(10_000);
    console.info(
      `[bench] 10,000 Prompts avg query time: ${avgMs.toFixed(2)} ms`,
    );
    expect(avgMs).toBeLessThan(16);
  });

  it("stays under 16 ms on worst-case zero-match typo query across 10,000 Prompts", async () => {
    const store = createInMemoryArtifactStore(createSyntheticDataset(10_000));
    const engine = createCatalogEngine({ store });

    // Warmup index + search docs
    await engine.query({ query: "audit" });
    await engine.query({ query: "zzzzzz" });

    const iterations = 3;
    const start = performance.now();
    for (let i = 0; i < iterations; i++) {
      const page = await engine.query({ query: "zzzzzz" });
      expect(page.total).toBe(0);
    }
    const avgMs = (performance.now() - start) / iterations;
    console.info(
      `[bench] 10,000 Prompts worst-case zero-match typo query: ${avgMs.toFixed(2)} ms`,
    );
    expect(avgMs).toBeLessThan(16);
  });
});
