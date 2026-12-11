import { z } from "zod";

export const CATALOG_SCHEMA_VERSION = 1 as const;

export const CatalogCategorySchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  order: z.number().int(),
});

export const CatalogTagSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
});

export const RawCatalogConfigSchema = z.strictObject({
  categories: z.array(CatalogCategorySchema).min(1),
  tags: z.array(CatalogTagSchema),
});

export const PromptFrontmatterSchema = z.strictObject({
  title: z.string().trim().min(1),
  category: z.string().trim().min(1),
  usageNote: z.string().trim().min(1),
  tags: z.array(z.string().trim().min(1)).default([]),
  contextTags: z.array(z.string().trim().min(1)).default([]),
});

export const PromptSummarySchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  categoryIdx: z.number().int().nonnegative(),
  usageNote: z.string().min(1),
  tagIdxs: z.array(z.number().int().nonnegative()),
  contextTags: z.array(z.string()),
  fields: z.array(z.string()),
  bucketId: z.number().int().nonnegative(),
  searchTitle: z.string(),
  searchText: z.string(),
});

export const CatalogIndexSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  buildId: z.string().min(1),
  categories: z.array(CatalogCategorySchema),
  tags: z.array(CatalogTagSchema),
  prompts: z.array(PromptSummarySchema),
});

export const PromptDocumentSchema = z.strictObject({
  id: z.string().min(1),
  rawContent: z.string().min(1),
  previewText: z.string().min(1),
  isTruncated: z.boolean(),
});

export const CatalogBucketSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  buildId: z.string().min(1),
  bucketId: z.number().int().nonnegative(),
  documents: z.array(PromptDocumentSchema).min(1),
});

export const CatalogManifestBucketEntrySchema = z.strictObject({
  bucketId: z.number().int().nonnegative(),
  file: z.string().min(1),
  count: z.number().int().positive(),
});

export const CatalogManifestSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  buildId: z.string().min(1),
  promptCount: z.number().int().nonnegative(),
  indexFile: z.string().min(1),
  bucketCount: z.number().int().nonnegative(),
  buckets: z.array(CatalogManifestBucketEntrySchema),
});

export type CatalogCategoryRecord = z.infer<typeof CatalogCategorySchema>;
export type CatalogTagRecord = z.infer<typeof CatalogTagSchema>;
export type RawCatalogConfigRecord = z.infer<typeof RawCatalogConfigSchema>;
export type PromptFrontmatter = z.infer<typeof PromptFrontmatterSchema>;
export type PromptSummary = z.infer<typeof PromptSummarySchema>;
export type CatalogIndex = z.infer<typeof CatalogIndexSchema>;
export type PromptDocument = z.infer<typeof PromptDocumentSchema>;
export type CatalogBucket = z.infer<typeof CatalogBucketSchema>;
export type CatalogManifestBucketEntry = z.infer<
  typeof CatalogManifestBucketEntrySchema
>;
export type CatalogManifest = z.infer<typeof CatalogManifestSchema>;
