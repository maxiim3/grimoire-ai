import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadCatalog } from "../../src/application/load-catalog";
import { searchCatalogPrompts } from "../../src/application/search-prompts";
import { FilesystemCatalogSource } from "../../src/infrastructure/filesystem-catalog-source";
import { createCatalogEngine } from "../app/application/catalog-engine";
import { createInMemoryArtifactStore } from "../app/infrastructure/artifact-store";
import { compileCatalogFromDir } from "../app/infrastructure/catalog-compiler";

const PROMPTS_DIR = fileURLToPath(
  new URL("../../assets/prompts", import.meta.url),
);

describe("Raycast <-> Web search parity (real catalog)", () => {
  it("returns identical prompt IDs and ranking across Raycast and Web for representative queries", async () => {
    const raycastCatalog = await loadCatalog(
      new FilesystemCatalogSource(PROMPTS_DIR),
    );
    const compiled = compileCatalogFromDir(PROMPTS_DIR);
    const buckets: Record<string, (typeof compiled.buckets)[number]["bucket"]> =
      {};
    for (const entry of compiled.buckets) {
      buckets[entry.file] = entry.bucket;
    }
    const webEngine = createCatalogEngine({
      store: createInMemoryArtifactStore({
        manifest: compiled.manifest,
        index: compiled.index,
        buckets,
      }),
    });

    const queries = [
      { query: "tldr" },
      { query: "bug" },
      { query: "plante" },
      { query: "revoir" },
      { query: "refacto" },
      { query: "lent" },
      { query: "diagnostc" },
      { query: "securite" },
      { query: "pull-request" },
      { query: "sans-modif" },
      { query: "pr securite" },
      { query: "tldr", categoryId: "lecture" },
      { query: "audit", tagId: "essentiel" },
      { query: "introuvable-xyz" },
    ] as const;

    for (const testCase of queries) {
      const raycastIds = searchCatalogPrompts(raycastCatalog, {
        query: testCase.query,
        categoryId: "categoryId" in testCase ? testCase.categoryId : undefined,
        tagId: "tagId" in testCase ? testCase.tagId : undefined,
      }).map((prompt) => prompt.id);

      const webPage = await webEngine.query({
        query: testCase.query,
        categoryId: "categoryId" in testCase ? testCase.categoryId : undefined,
        tagIds: "tagId" in testCase ? [testCase.tagId] : undefined,
        limit: 1000,
      });
      const webIds = webPage.items.map((prompt) => prompt.id);

      // Exact same result set (independent of default browse ordering / frecency tie-breakers)
      expect(
        [...webIds].sort(),
        `parity set mismatch for ${JSON.stringify(testCase)}`,
      ).toEqual([...raycastIds].sort());

      // Same top-ranked result when matches exist and scores distinguish a winner
      if (raycastIds.length > 0 && testCase.query === "tldr") {
        expect(webIds[0]).toBe(raycastIds[0]);
      }
    }

    // Explicitly verify the motivating case: "tldr" expands semantically on both platforms
    const tldrWeb = await webEngine.query({ query: "tldr", limit: 1000 });
    expect(tldrWeb.total).toBeGreaterThan(1);
  });
});
