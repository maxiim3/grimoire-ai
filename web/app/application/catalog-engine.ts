import { normalizeQueryTokens as coreNormalizeQueryTokens } from "../../../core/normalize";
import {
  prepareQueryTokens,
  prepareSearchDocument,
  scorePreparedDocument,
  type PreparedSearchDocument,
} from "../../../core/search";
import type {
  CatalogCategoryRecord,
  CatalogIndex,
  CatalogManifest,
  CatalogTagRecord,
  PromptDocument,
  PromptSummary,
} from "../domain/catalog-schema";
import {
  computeFrecencyScore,
  filterKnownFavoriteIds,
  type FrecencyMap,
} from "../domain/favorites-frecency";
import {
  ArtifactStoreError,
  type ArtifactStore,
} from "../infrastructure/artifact-store";
import {
  substitutePromptFields,
  tokenizePromptContent,
  type FieldValues,
  type PromptTextSegment,
} from "../utils/fields";

export const DEFAULT_PAGE_LIMIT = 40;
const MAX_PAGE_LIMIT = 1000;
const VALID_PROMPT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

export interface PromptSummaryView {
  readonly id: string;
  readonly title: string;
  readonly category: CatalogCategoryRecord;
  readonly usageNote: string;
  readonly tags: readonly CatalogTagRecord[];
  readonly contextTags: readonly string[];
  readonly fields: readonly string[];
  readonly bucketId: number;
}

export interface PromptDetailView extends PromptSummaryView {
  readonly rawContent: string;
  readonly previewText: string;
  readonly isTruncated: boolean;
}

export interface QueryCriteria {
  readonly query?: string;
  readonly categoryId?: string | null;
  readonly tagIds?: readonly string[];
  readonly cursor?: string | null;
  readonly limit?: number;
  readonly favoriteIds?: readonly string[];
  readonly frecency?: FrecencyMap;
  readonly favoritesOnly?: boolean;
  readonly now?: number;
}

export interface FacetCounts {
  readonly categories: Readonly<Record<string, number>>;
  readonly tags: Readonly<Record<string, number>>;
}

export interface QueryPage {
  readonly items: readonly PromptSummaryView[];
  readonly total: number;
  readonly totalCatalogCount: number;
  readonly knownFavoriteCount: number;
  readonly facetCounts: FacetCounts;
  readonly nextCursor: string | null;
  readonly categories: readonly CatalogCategoryRecord[];
  readonly tags: readonly CatalogTagRecord[];
  readonly buildId: string;
}

export interface PreparedPrompt {
  readonly text: string;
  readonly segments: readonly PromptTextSegment[];
  readonly unfilledFields: readonly string[];
}

interface PreparedPromptEntry {
  readonly order: number;
  readonly summary: PromptSummary;
  readonly view: PromptSummaryView;
  readonly categoryId: string;
  readonly tagIdSet: ReadonlySet<string>;
  readonly tagIds: readonly string[];
  searchDoc: PreparedSearchDocument | null;
}

function getSearchDoc(entry: PreparedPromptEntry): PreparedSearchDocument {
  if (entry.searchDoc === null) {
    entry.searchDoc = prepareSearchDocument({
      title: entry.summary.title,
      usageNote: entry.summary.usageNote,
      categoryId: entry.view.category.id,
      categoryLabel: entry.view.category.label,
      tagIds: entry.tagIds,
      tagLabels: entry.view.tags.map((tag) => tag.label),
      contextTags: entry.summary.contextTags,
      fields: entry.summary.fields,
    });
  }
  return entry.searchDoc;
}

interface LoadedCatalogState {
  readonly manifest: CatalogManifest;
  readonly index: CatalogIndex;
  readonly entries: readonly PreparedPromptEntry[];
  readonly entryById: ReadonlyMap<string, PreparedPromptEntry>;
  readonly knownPromptIds: ReadonlySet<string>;
  readonly bucketFileById: ReadonlyMap<number, string>;
}

const UNKNOWN_CATEGORY: CatalogCategoryRecord = {
  id: "unknown",
  label: "Inconnue",
  order: Number.MAX_SAFE_INTEGER,
};

export function normalizeQueryTokens(rawQuery: string): readonly string[] {
  return coreNormalizeQueryTokens(rawQuery);
}

export function isValidPromptId(id: string): boolean {
  return (
    id.length > 0 && !id.startsWith("_") && VALID_PROMPT_ID_PATTERN.test(id)
  );
}

function parseCursor(cursor: string | null | undefined): number {
  if (!cursor) {
    return 0;
  }
  const parsed = Number.parseInt(cursor, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isInteger(limit) || limit < 1) {
    return DEFAULT_PAGE_LIMIT;
  }
  return Math.min(limit, MAX_PAGE_LIMIT);
}

export function preparePromptCopy(
  doc: Pick<PromptDocument, "rawContent">,
  fieldValues?: FieldValues,
): PreparedPrompt {
  const text = substitutePromptFields(doc.rawContent, fieldValues);
  const segments = tokenizePromptContent(doc.rawContent, fieldValues);

  const unfilledFields: string[] = [];
  const seenUnfilled = new Set<string>();
  for (const segment of segments) {
    if (
      segment.kind === "field" &&
      !segment.isFilled &&
      !seenUnfilled.has(segment.name)
    ) {
      seenUnfilled.add(segment.name);
      unfilledFields.push(segment.name);
    }
  }

  return {
    text,
    segments,
    unfilledFields,
  };
}

export class CatalogEngine {
  private readonly store: ArtifactStore;
  private state: LoadedCatalogState | null = null;
  private loadingPromise: Promise<LoadedCatalogState> | null = null;
  private readonly bucketCache = new Map<
    number,
    ReadonlyMap<string, PromptDocument>
  >();

  constructor(store: ArtifactStore) {
    this.store = store;
  }

  invalidateCache(): void {
    this.state = null;
    this.loadingPromise = null;
    this.bucketCache.clear();
  }

  private async ensureLoaded(): Promise<LoadedCatalogState> {
    if (this.state) {
      return this.state;
    }
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = this.loadState().finally(() => {
      this.loadingPromise = null;
    });
    return this.loadingPromise;
  }

  private async loadState(allowRetry = true): Promise<LoadedCatalogState> {
    const manifest = await this.store.loadManifest();
    let index: CatalogIndex;
    try {
      index = await this.store.loadIndex(manifest.indexFile);
    } catch (error) {
      if (
        allowRetry &&
        error instanceof ArtifactStoreError &&
        error.code === "NOT_FOUND"
      ) {
        return this.loadState(false);
      }
      throw error;
    }

    if (index.buildId !== manifest.buildId) {
      if (allowRetry) {
        return this.loadState(false);
      }
      throw new ArtifactStoreError(
        "INVALID_ARTIFACT",
        `Catalog index buildId "${index.buildId}" does not match manifest "${manifest.buildId}"`,
      );
    }

    const categories = index.categories;
    const tags = index.tags;
    const entries: PreparedPromptEntry[] = new Array(index.prompts.length);
    const entryById = new Map<string, PreparedPromptEntry>();

    for (let i = 0; i < index.prompts.length; i++) {
      const summary = index.prompts[i]!;
      const category = categories[summary.categoryIdx] ?? UNKNOWN_CATEGORY;
      const resolvedTags: CatalogTagRecord[] = [];
      const tagIds: string[] = [];

      for (let j = 0; j < summary.tagIdxs.length; j++) {
        const tag = tags[summary.tagIdxs[j]!];
        if (tag) {
          resolvedTags.push(tag);
          tagIds.push(tag.id);
        }
      }

      const view: PromptSummaryView = {
        id: summary.id,
        title: summary.title,
        category,
        usageNote: summary.usageNote,
        tags: resolvedTags,
        contextTags: summary.contextTags,
        fields: summary.fields,
        bucketId: summary.bucketId,
      };

      const entry: PreparedPromptEntry = {
        order: i,
        summary,
        view,
        categoryId: category.id,
        tagIdSet: new Set(tagIds),
        tagIds,
        searchDoc: null,
      };

      entries[i] = entry;
      entryById.set(summary.id, entry);
    }

    const bucketFileById = new Map<number, string>();
    for (const bucketEntry of manifest.buckets) {
      bucketFileById.set(bucketEntry.bucketId, bucketEntry.file);
    }

    this.state = {
      manifest,
      index,
      entries,
      entryById,
      knownPromptIds: new Set(entryById.keys()),
      bucketFileById,
    };
    this.bucketCache.clear();
    return this.state;
  }

  async query(criteria: QueryCriteria = {}): Promise<QueryPage> {
    const state = await this.ensureLoaded();
    const preparedTokens = prepareQueryTokens(criteria.query ?? "");
    const hasTokens = preparedTokens.length > 0;
    const categoryId = criteria.categoryId ?? null;
    const activeTagIds = (criteria.tagIds ?? []).filter((id) => id.length > 0);
    const hasActiveTags = activeTagIds.length > 0;
    const limit = clampLimit(criteria.limit);
    const offset = parseCursor(criteria.cursor);
    const favoriteIdSet =
      criteria.favoriteIds && criteria.favoriteIds.length > 0
        ? new Set(criteria.favoriteIds)
        : null;
    const favoritesOnly = criteria.favoritesOnly === true;
    const frecency = criteria.frecency;
    const hasPersonalRanking =
      favoriteIdSet !== null ||
      (frecency !== undefined && Object.keys(frecency).length > 0);
    const now = criteria.now ?? Date.now();

    const categoryCounts: Record<string, number> = {};
    for (const cat of state.index.categories) {
      categoryCounts[cat.id] = 0;
    }

    const tagCounts: Record<string, number> = {};
    for (const tag of state.index.tags) {
      tagCounts[tag.id] = 0;
    }

    const matched: PreparedPromptEntry[] = [];
    const scores: number[] = [];

    const entries = state.entries;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!;

      // 0. Favorites-only filter check
      if (favoritesOnly && !favoriteIdSet?.has(entry.view.id)) {
        continue;
      }

      // 1. Text search check via shared core engine (direct + synonyms + typo fallback)
      let entryScore = 0;
      if (hasTokens) {
        entryScore = scorePreparedDocument(getSearchDoc(entry), preparedTokens);
        if (entryScore === 0) {
          continue;
        }
      }

      // 2. Tag filter check (AND semantics)
      let matchesTags = true;
      if (hasActiveTags) {
        for (let t = 0; t < activeTagIds.length; t++) {
          if (!entry.tagIdSet.has(activeTagIds[t]!)) {
            matchesTags = false;
            break;
          }
        }
      }

      // Category facet counts reflect query + active tags (ignoring active categoryId)
      if (matchesTags && categoryCounts[entry.categoryId] !== undefined) {
        categoryCounts[entry.categoryId]!++;
      }

      if (!matchesTags) {
        continue;
      }

      // 3. Category filter check
      if (categoryId !== null && entry.categoryId !== categoryId) {
        continue;
      }

      // Tag facet counts reflect query + active categoryId + active tags
      for (let t = 0; t < entry.tagIds.length; t++) {
        const tid = entry.tagIds[t]!;
        if (tagCounts[tid] !== undefined) {
          tagCounts[tid]!++;
        }
      }

      matched.push(entry);
      if (hasTokens) {
        scores.push(entryScore);
      }
    }

    let orderedEntries: readonly PreparedPromptEntry[];
    if (hasTokens && matched.length > 1) {
      const hasFrecency =
        frecency !== undefined && Object.keys(frecency).length > 0;
      const frecencyScores = hasFrecency
        ? new Array<number>(matched.length)
        : null;
      const indices = new Array<number>(matched.length);
      for (let i = 0; i < matched.length; i++) {
        indices[i] = i;
        if (frecencyScores) {
          frecencyScores[i] = computeFrecencyScore(
            frecency![matched[i]!.view.id],
            now,
          );
        }
      }
      indices.sort((a, b) => {
        const scoreDiff = scores[b]! - scores[a]!;
        if (scoreDiff !== 0) {
          return scoreDiff;
        }
        if (frecencyScores) {
          const frecencyDiff = frecencyScores[b]! - frecencyScores[a]!;
          if (frecencyDiff !== 0) {
            return frecencyDiff;
          }
        }
        return matched[a]!.order - matched[b]!.order;
      });
      orderedEntries = indices.map((idx) => matched[idx]!);
    } else if (!hasTokens && hasPersonalRanking && matched.length > 1) {
      const frecencyScores = new Array<number>(matched.length);
      const isFavoriteFlags = new Array<number>(matched.length);
      const indices = new Array<number>(matched.length);
      for (let i = 0; i < matched.length; i++) {
        const id = matched[i]!.view.id;
        indices[i] = i;
        isFavoriteFlags[i] = favoriteIdSet?.has(id) ? 1 : 0;
        frecencyScores[i] = frecency
          ? computeFrecencyScore(frecency[id], now)
          : 0;
      }
      indices.sort((a, b) => {
        const favDiff = isFavoriteFlags[b]! - isFavoriteFlags[a]!;
        if (favDiff !== 0) {
          return favDiff;
        }
        const frecencyDiff = frecencyScores[b]! - frecencyScores[a]!;
        if (frecencyDiff !== 0) {
          return frecencyDiff;
        }
        return matched[a]!.order - matched[b]!.order;
      });
      orderedEntries = indices.map((idx) => matched[idx]!);
    } else {
      orderedEntries = matched;
    }

    const total = orderedEntries.length;
    const knownFavoriteCount = criteria.favoriteIds
      ? filterKnownFavoriteIds(criteria.favoriteIds, state.knownPromptIds).length
      : 0;
    const pageSlice = orderedEntries
      .slice(offset, offset + limit)
      .map((entry) => entry.view);
    const nextCursor = offset + limit < total ? String(offset + limit) : null;

    return {
      items: pageSlice,
      total,
      totalCatalogCount: state.entries.length,
      knownFavoriteCount,
      facetCounts: {
        categories: categoryCounts,
        tags: tagCounts,
      },
      nextCursor,
      categories: state.index.categories,
      tags: state.index.tags,
      buildId: state.manifest.buildId,
    };
  }

  async getPrompt(id: string): Promise<PromptDetailView | null> {
    if (!isValidPromptId(id)) {
      return null;
    }

    return this.getPromptInternal(id, true);
  }

  private async getPromptInternal(
    id: string,
    allowStaleRetry: boolean,
  ): Promise<PromptDetailView | null> {
    const state = await this.ensureLoaded();
    const entry = state.entryById.get(id);
    if (!entry) {
      return null;
    }

    const bucketId = entry.summary.bucketId;
    let bucketDocs = this.bucketCache.get(bucketId);

    if (!bucketDocs) {
      const bucketFile = state.bucketFileById.get(bucketId);
      if (!bucketFile) {
        return null;
      }

      try {
        const bucket = await this.store.loadBucket(bucketFile);
        if (bucket.buildId !== state.manifest.buildId) {
          if (allowStaleRetry) {
            this.invalidateCache();
            return this.getPromptInternal(id, false);
          }
          throw new ArtifactStoreError(
            "INVALID_ARTIFACT",
            `Stale bucket buildId "${bucket.buildId}" (expected "${state.manifest.buildId}")`,
          );
        }

        const docMap = new Map<string, PromptDocument>();
        for (const doc of bucket.documents) {
          docMap.set(doc.id, doc);
        }
        this.bucketCache.set(bucketId, docMap);
        bucketDocs = docMap;
      } catch (error) {
        if (
          allowStaleRetry &&
          error instanceof ArtifactStoreError &&
          error.code === "NOT_FOUND"
        ) {
          this.invalidateCache();
          return this.getPromptInternal(id, false);
        }
        throw error;
      }
    }

    const doc = bucketDocs.get(id);
    if (!doc) {
      return null;
    }

    return {
      ...entry.view,
      rawContent: doc.rawContent,
      previewText: doc.previewText,
      isTruncated: doc.isTruncated,
    };
  }

  prepareCopy(
    doc: Pick<PromptDocument, "rawContent">,
    fieldValues?: FieldValues,
  ): PreparedPrompt {
    return preparePromptCopy(doc, fieldValues);
  }
}

export function createCatalogEngine(options: {
  readonly store: ArtifactStore;
}): CatalogEngine {
  return new CatalogEngine(options.store);
}
