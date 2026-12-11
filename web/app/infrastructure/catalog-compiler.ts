import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import {
  CATALOG_SCHEMA_VERSION,
  CatalogBucketSchema,
  CatalogIndexSchema,
  CatalogManifestSchema,
  PromptFrontmatterSchema,
  RawCatalogConfigSchema,
  type CatalogBucket,
  type CatalogIndex,
  type CatalogManifest,
  type PromptDocument,
  type PromptSummary,
} from "../domain/catalog-schema";
import {
  normalizeSearchParts,
  normalizeSearchText,
} from "../domain/normalize";
import {
  createPreviewText,
  extractPromptId,
  isPublishedPromptFile,
} from "../utils/catalog";
import { extractPromptFieldNames } from "../utils/fields";

const FRONTMATTER_SPLIT_PATTERN =
  /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/;

export const DEFAULT_BUCKET_SIZE = 75;
export const MIN_BUCKET_SIZE = 50;
export const MAX_BUCKET_SIZE = 100;
export const DEFAULT_PRERENDER_THRESHOLD = 200;

export interface CompileCatalogOptions {
  readonly bucketSize?: number;
}

export interface CompiledBucketArtifact {
  readonly bucketId: number;
  readonly file: string;
  readonly data: CatalogBucket;
  readonly json: string;
}

export interface CompiledCatalogArtifacts {
  readonly manifest: CatalogManifest;
  readonly manifestJson: string;
  readonly index: CatalogIndex;
  readonly indexFile: string;
  readonly indexJson: string;
  readonly buckets: readonly CompiledBucketArtifact[];
}

interface ParsedPromptEntry {
  readonly id: string;
  readonly title: string;
  readonly categoryIdx: number;
  readonly categoryOrder: number;
  readonly usageNote: string;
  readonly tagIdxs: readonly number[];
  readonly contextTags: readonly string[];
  readonly fields: readonly string[];
  readonly searchTitle: string;
  readonly searchText: string;
  readonly rawContent: string;
  readonly previewText: string;
  readonly isTruncated: boolean;
}

function shortHash(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex").slice(0, 12);
}

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function splitMarkdownFrontmatter(
  rawFile: string,
  fileName: string,
): { readonly yamlBlock: string; readonly rawContent: string } {
  const normalized = rawFile.replace(/\r\n/g, "\n");
  const match = normalized.match(FRONTMATTER_SPLIT_PATTERN);
  if (!match) {
    throw new Error(`Invalid or missing YAML frontmatter in "${fileName}"`);
  }

  const yamlBlock = match[1] ?? "";
  const rawContent = (match[2] ?? "").trim();
  if (rawContent.length === 0) {
    throw new Error(`Empty Markdown body in "${fileName}"`);
  }

  return { yamlBlock, rawContent };
}

export function compileCatalogFromDir(
  promptsDir: string,
  options: CompileCatalogOptions = {},
): CompiledCatalogArtifacts {
  const bucketSize = options.bucketSize ?? DEFAULT_BUCKET_SIZE;
  if (!Number.isInteger(bucketSize) || bucketSize < 1) {
    throw new Error(`bucketSize must be a positive integer, got ${bucketSize}`);
  }

  const configPath = join(promptsDir, "config.json");
  if (!existsSync(configPath)) {
    throw new Error(`Missing catalog config.json in "${promptsDir}"`);
  }

  const rawConfigJson = JSON.parse(readFileSync(configPath, "utf8")) as unknown;
  const parsedConfig = RawCatalogConfigSchema.parse(rawConfigJson);

  const categories = [...parsedConfig.categories].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id, "en"),
  );
  const tags = [...parsedConfig.tags];

  const categoryIndexById = new Map<string, number>(
    categories.map((cat, idx) => [cat.id, idx]),
  );
  const tagIndexById = new Map<string, number>(
    tags.map((tag, idx) => [tag.id, idx]),
  );

  const mdFiles = readdirSync(promptsDir)
    .filter((name) => name.toLowerCase().endsWith(".md"))
    .filter((name) => isPublishedPromptFile(name))
    .sort((a, b) => a.localeCompare(b, "en"));

  const entries: ParsedPromptEntry[] = [];

  for (const fileName of mdFiles) {
    const id = extractPromptId(fileName);
    const rawFile = readFileSync(join(promptsDir, fileName), "utf8");
    const { yamlBlock, rawContent } = splitMarkdownFrontmatter(
      rawFile,
      fileName,
    );

    const parsedYaml = parseYaml(yamlBlock) as unknown;
    const frontmatter = PromptFrontmatterSchema.parse(parsedYaml);

    const categoryIdx = categoryIndexById.get(frontmatter.category);
    if (categoryIdx === undefined) {
      throw new Error(
        `Unknown category "${frontmatter.category}" in "${fileName}"`,
      );
    }

    const tagIdxs: number[] = [];
    const tagSearchParts: string[] = [];
    for (const tagId of frontmatter.tags) {
      const tagIdx = tagIndexById.get(tagId);
      if (tagIdx === undefined) {
        throw new Error(`Unknown tag "${tagId}" in "${fileName}"`);
      }
      tagIdxs.push(tagIdx);
      const tagRecord = tags[tagIdx]!;
      tagSearchParts.push(tagRecord.id, tagRecord.label);
    }

    const fields = extractPromptFieldNames(rawContent);
    const { previewText, isTruncated } = createPreviewText(rawContent);
    const searchTitle = normalizeSearchText(frontmatter.title);
    const searchText = normalizeSearchParts([
      frontmatter.title,
      frontmatter.usageNote,
      ...frontmatter.contextTags,
      ...tagSearchParts,
      ...fields,
    ]);

    entries.push({
      id,
      title: frontmatter.title,
      categoryIdx,
      categoryOrder: categories[categoryIdx]!.order,
      usageNote: frontmatter.usageNote,
      tagIdxs,
      contextTags: frontmatter.contextTags,
      fields,
      searchTitle,
      searchText,
      rawContent,
      previewText,
      isTruncated,
    });
  }

  entries.sort((a, b) => {
    if (a.categoryOrder !== b.categoryOrder) {
      return a.categoryOrder - b.categoryOrder;
    }
    const titleDiff = a.title.localeCompare(b.title, "fr");
    if (titleDiff !== 0) {
      return titleDiff;
    }
    return a.id.localeCompare(b.id, "en");
  });

  const bucketCount = Math.max(1, Math.ceil(entries.length / bucketSize));
  const rawBucketsMap = new Map<number, PromptDocument[]>();
  const promptSummaries: PromptSummary[] = [];

  for (const entry of entries) {
    const bucketId = fnv1a32(entry.id) % bucketCount;
    let bucketDocs = rawBucketsMap.get(bucketId);
    if (!bucketDocs) {
      bucketDocs = [];
      rawBucketsMap.set(bucketId, bucketDocs);
    }

    bucketDocs.push({
      id: entry.id,
      rawContent: entry.rawContent,
      previewText: entry.previewText,
      isTruncated: entry.isTruncated,
    });

    promptSummaries.push({
      id: entry.id,
      title: entry.title,
      categoryIdx: entry.categoryIdx,
      usageNote: entry.usageNote,
      tagIdxs: [...entry.tagIdxs],
      contextTags: [...entry.contextTags],
      fields: [...entry.fields],
      bucketId,
      searchTitle: entry.searchTitle,
      searchText: entry.searchText,
    });
  }

  const sortedBucketEntries = [...rawBucketsMap.entries()].sort(
    (a, b) => a[0] - b[0],
  );

  const contentSeed = JSON.stringify({
    schemaVersion: CATALOG_SCHEMA_VERSION,
    categories,
    tags,
    prompts: promptSummaries,
    buckets: sortedBucketEntries,
  });
  const buildId = shortHash(contentSeed);

  const buckets: CompiledBucketArtifact[] = sortedBucketEntries.map(
    ([bucketId, documents]) => {
      const data = CatalogBucketSchema.parse({
        schemaVersion: CATALOG_SCHEMA_VERSION,
        buildId,
        bucketId,
        documents,
      });
      const json = JSON.stringify(data);
      const hash = shortHash(json);
      const file = `chunks/bucket-${bucketId}.${hash}.json`;
      return { bucketId, file, data, json };
    },
  );

  const index = CatalogIndexSchema.parse({
    schemaVersion: CATALOG_SCHEMA_VERSION,
    buildId,
    categories,
    tags,
    prompts: promptSummaries,
  });
  const indexJson = JSON.stringify(index);
  const indexHash = shortHash(indexJson);
  const indexFile = `catalog-index.${indexHash}.json`;

  const manifest = CatalogManifestSchema.parse({
    schemaVersion: CATALOG_SCHEMA_VERSION,
    buildId,
    promptCount: promptSummaries.length,
    indexFile,
    bucketCount: buckets.length,
    buckets: buckets.map((bucket) => ({
      bucketId: bucket.bucketId,
      file: bucket.file,
      count: bucket.data.documents.length,
    })),
  });
  const manifestJson = JSON.stringify(manifest, null, 2);

  return {
    manifest,
    manifestJson,
    index,
    indexFile,
    indexJson,
    buckets,
  };
}

function cleanStaleArtifacts(outputDir: string): void {
  if (existsSync(outputDir)) {
    for (const entry of readdirSync(outputDir)) {
      if (
        entry === "catalog-manifest.json" ||
        /^catalog-index\.[a-f0-9]+\.json$/.test(entry)
      ) {
        unlinkSync(join(outputDir, entry));
      }
    }
  }

  const chunksDir = join(outputDir, "chunks");
  if (existsSync(chunksDir)) {
    for (const entry of readdirSync(chunksDir)) {
      if (/^bucket-\d+\.[a-f0-9]+\.json$/.test(entry)) {
        unlinkSync(join(chunksDir, entry));
      }
    }
  }
}

export function writeCatalogArtifacts(
  outputDir: string,
  artifacts: CompiledCatalogArtifacts,
): void {
  mkdirSync(join(outputDir, "chunks"), { recursive: true });
  cleanStaleArtifacts(outputDir);

  writeFileSync(
    join(outputDir, "catalog-manifest.json"),
    artifacts.manifestJson,
    "utf8",
  );
  writeFileSync(join(outputDir, artifacts.indexFile), artifacts.indexJson, "utf8");

  for (const bucket of artifacts.buckets) {
    writeFileSync(join(outputDir, bucket.file), bucket.json, "utf8");
  }
}

export function getPrerenderThreshold(rawThreshold?: string): number {
  const parsed = Number.parseInt(rawThreshold ?? "", 10);
  if (Number.isInteger(parsed) && parsed >= 0) {
    return parsed;
  }
  return DEFAULT_PRERENDER_THRESHOLD;
}
