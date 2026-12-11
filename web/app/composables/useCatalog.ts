import type {
  CatalogBucket,
  CatalogIndex,
  CatalogManifest,
  PromptDocument,
} from "~/domain/catalog-schema";
import { normalizeBaseUrl } from "~/utils/base-url";
import type { WebCatalog, WebPrompt } from "~/utils/catalog";

function resolveArtifactUrl(baseURL: string, relativePath: string): string {
  const cleanPath = relativePath.replace(/^\/+/, "");
  return `${normalizeBaseUrl(baseURL)}${cleanPath}`;
}

export function hydrateWebCatalog(
  index: CatalogIndex,
  buckets: readonly CatalogBucket[],
): WebCatalog {
  const documentById = new Map<string, PromptDocument>();
  for (const bucket of buckets) {
    for (const doc of bucket.documents) {
      documentById.set(doc.id, doc);
    }
  }

  const prompts: WebPrompt[] = index.prompts.map((summary) => {
    const category = index.categories[summary.categoryIdx] ?? {
      id: "unknown",
      label: "Inconnue",
      order: Number.MAX_SAFE_INTEGER,
    };
    const tags = summary.tagIdxs
      .map((tagIdx) => index.tags[tagIdx])
      .filter((tag): tag is NonNullable<typeof tag> => tag !== undefined);
    const doc = documentById.get(summary.id);

    return {
      id: summary.id,
      title: summary.title,
      category,
      usageNote: summary.usageNote,
      tags,
      contextTags: [...summary.contextTags],
      fields: [...summary.fields],
      rawContent: doc?.rawContent ?? "",
      previewText: doc?.previewText ?? "",
      isTruncated: doc?.isTruncated ?? false,
    };
  });

  return {
    categories: index.categories,
    tags: index.tags,
    prompts,
  };
}

export function useCatalog() {
  const config = useRuntimeConfig();
  const baseURL = normalizeBaseUrl(config.app.baseURL);

  return useAsyncData<WebCatalog>("grimoire-catalog", async () => {
    const fetchArtifact = async <T>(relativePath: string): Promise<T> => {
      const cleanPath = relativePath.replace(/^\/+/, "");
      if (import.meta.server && typeof config.catalogDir === "string") {
        const [{ readFile }, { join }] = await Promise.all([
          import("node:fs/promises"),
          import("node:path"),
        ]);
        const raw = await readFile(join(config.catalogDir, cleanPath), "utf8");
        return JSON.parse(raw) as T;
      }
      return $fetch<T>(resolveArtifactUrl(baseURL, cleanPath));
    };

    const manifest = await fetchArtifact<CatalogManifest>(
      "catalog-manifest.json",
    );

    const [index, ...buckets] = await Promise.all([
      fetchArtifact<CatalogIndex>(manifest.indexFile),
      ...manifest.buckets.map((entry) =>
        fetchArtifact<CatalogBucket>(entry.file),
      ),
    ]);

    return hydrateWebCatalog(index, buckets);
  });
}
