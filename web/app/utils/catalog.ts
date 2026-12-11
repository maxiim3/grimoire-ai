import {
  extractPromptFieldNames,
  substitutePromptFields,
  type FieldValues,
} from "./fields";

const FRONTMATTER_PATTERN = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
const PREVIEW_MAX_CHARS = 240;

export interface CatalogCategory {
  readonly id: string;
  readonly label: string;
  readonly order: number;
}

export interface CatalogTag {
  readonly id: string;
  readonly label: string;
}

export interface RawCatalogConfig {
  readonly categories: readonly CatalogCategory[];
  readonly tags: readonly CatalogTag[];
}

export interface RawPromptRecord {
  readonly stem?: string;
  readonly path?: string;
  readonly title: string;
  readonly category: string;
  readonly usageNote: string;
  readonly tags?: readonly string[];
  readonly contextTags?: readonly string[];
  readonly rawbody?: string;
}

export interface WebPrompt {
  readonly id: string;
  readonly title: string;
  readonly category: CatalogCategory;
  readonly usageNote: string;
  readonly tags: readonly CatalogTag[];
  readonly contextTags: readonly string[];
  readonly fields: readonly string[];
  readonly rawContent: string;
  readonly previewText: string;
  readonly isTruncated: boolean;
}

export interface WebCatalog {
  readonly categories: readonly CatalogCategory[];
  readonly tags: readonly CatalogTag[];
  readonly prompts: readonly WebPrompt[];
}

export function extractPromptId(stemOrPath: string): string {
  const normalized = stemOrPath.replace(/^\/+/, "").replace(/\.md$/i, "");
  const segments = normalized.split("/");
  return segments[segments.length - 1] ?? "";
}

export function isPublishedPromptFile(stemOrFilename: string): boolean {
  const id = extractPromptId(stemOrFilename);
  return id.length > 0 && !id.startsWith("_");
}

export function extractRawMarkdownBody(rawbody: string): string {
  const normalized = rawbody.replace(/\r\n/g, "\n");
  const withoutFrontmatter = normalized.replace(FRONTMATTER_PATTERN, "");
  return withoutFrontmatter.trim();
}

export function createPreviewText(
  rawContent: string,
  maxChars: number = PREVIEW_MAX_CHARS,
): { readonly previewText: string; readonly isTruncated: boolean } {
  if (rawContent.length <= maxChars) {
    return { previewText: rawContent, isTruncated: false };
  }

  const slice = rawContent.slice(0, maxChars);
  const lastWhitespace = slice.search(/\s+\S*$/);
  const cutoff =
    lastWhitespace > Math.floor(maxChars * 0.6) ? lastWhitespace : maxChars;
  const trimmed = slice.slice(0, cutoff).trimEnd();

  return {
    previewText: `${trimmed}…`,
    isTruncated: true,
  };
}

export function buildCatalog(
  rawPrompts: readonly RawPromptRecord[],
  rawConfig: RawCatalogConfig,
): WebCatalog {
  const categories = [...rawConfig.categories].sort(
    (a, b) => a.order - b.order,
  );
  const categoryById = new Map<string, CatalogCategory>(
    categories.map((category) => [category.id, category]),
  );
  const tagById = new Map<string, CatalogTag>(
    rawConfig.tags.map((tag) => [tag.id, tag]),
  );

  const prompts: WebPrompt[] = [];

  for (const record of rawPrompts) {
    const sourceKey = record.stem ?? record.path ?? "";
    if (!isPublishedPromptFile(sourceKey)) {
      continue;
    }

    const id = extractPromptId(sourceKey);
    const category = categoryById.get(record.category) ?? {
      id: record.category,
      label: record.category,
      order: Number.MAX_SAFE_INTEGER,
    };

    const tags: CatalogTag[] = (record.tags ?? []).map(
      (tagId) => tagById.get(tagId) ?? { id: tagId, label: tagId },
    );

    const rawContent = extractRawMarkdownBody(record.rawbody ?? "");
    const fields = extractPromptFieldNames(rawContent);
    const { previewText, isTruncated } = createPreviewText(rawContent);

    prompts.push({
      id,
      title: record.title,
      category,
      usageNote: record.usageNote,
      tags,
      contextTags: [...(record.contextTags ?? [])],
      fields,
      rawContent,
      previewText,
      isTruncated,
    });
  }

  prompts.sort((a, b) => {
    if (a.category.order !== b.category.order) {
      return a.category.order - b.category.order;
    }
    return a.title.localeCompare(b.title, "fr");
  });

  return {
    categories,
    tags: [...rawConfig.tags],
    prompts,
  };
}

export function getCopyPayload(
  prompt: Pick<WebPrompt, "rawContent">,
  fieldValues?: FieldValues,
): string {
  return substitutePromptFields(prompt.rawContent, fieldValues);
}

export function getPromptRoute(id: string): string {
  return `/prompts/${id}`;
}

export function getPublishedPromptRoutes(
  fileNames: readonly string[],
): string[] {
  return fileNames
    .filter((fileName) => fileName.toLowerCase().endsWith(".md"))
    .filter((fileName) => isPublishedPromptFile(fileName))
    .map((fileName) => extractPromptId(fileName))
    .sort((a, b) => a.localeCompare(b, "en"))
    .map((id) => getPromptRoute(id));
}

export function findPromptById(
  catalog: Pick<WebCatalog, "prompts">,
  id: string,
): WebPrompt | undefined {
  if (!isPublishedPromptFile(id)) {
    return undefined;
  }
  return catalog.prompts.find((prompt) => prompt.id === id);
}
