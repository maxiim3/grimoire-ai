import { extractPromptFields } from "../../core/fields";
import {
  prepareQueryTokens,
  prepareSearchDocument,
  scorePreparedDocument,
} from "../../core/search";
import { CategoryId, Prompt, TagId } from "./catalog";

/**
 * Filter and free-text criteria used to query the Prompt catalog.
 */
export interface PromptSearchCriteria {
  /** Free-text query split into whitespace tokens (AND logic across tokens). */
  readonly query?: string;
  /** Restrict results to a single SDLC Category ID. */
  readonly categoryId?: CategoryId;
  /** Restrict results to Prompts carrying a specific closed Tag ID. */
  readonly tagId?: TagId;
}

/**
 * Display label maps injected so queries also match localized Category and Tag labels.
 */
export interface PromptSearchOptions {
  readonly categoryLabels?: ReadonlyMap<CategoryId, string>;
  readonly tagLabels?: ReadonlyMap<TagId, string>;
}

/**
 * Filters and ranks Prompts using the shared core search engine (multi-token AND,
 * FR/EN SDLC synonym expansion, and 1-char typo tolerance).
 *
 * When a text query is present, results are sorted by descending relevance score
 * with the original input order (e.g. frecency) preserved as tie-breaker.
 * When the query is empty, original order is preserved unchanged.
 */
export function searchPrompts(
  prompts: readonly Prompt[],
  queryOrCriteria: string | PromptSearchCriteria,
  options?: PromptSearchOptions,
): readonly Prompt[] {
  const criteria: PromptSearchCriteria =
    typeof queryOrCriteria === "string"
      ? { query: queryOrCriteria }
      : queryOrCriteria;

  const preparedTokens = prepareQueryTokens(criteria.query ?? "");
  const { categoryId, tagId } = criteria;
  const categoryLabels = options?.categoryLabels;
  const tagLabels = options?.tagLabels;

  if (preparedTokens.length === 0 && !categoryId && !tagId) {
    return prompts;
  }

  const scoredMatches: Array<{
    readonly prompt: Prompt;
    readonly score: number;
    readonly index: number;
  }> = [];

  for (const [index, prompt] of prompts.entries()) {
    if (categoryId && prompt.category !== categoryId) {
      continue;
    }

    if (tagId && !prompt.tags.includes(tagId)) {
      continue;
    }

    if (preparedTokens.length === 0) {
      scoredMatches.push({ prompt, score: 0, index });
      continue;
    }

    const resolvedTagLabels: string[] = [];
    if (tagLabels) {
      for (const tag of prompt.tags) {
        const label = tagLabels.get(tag);
        if (label) {
          resolvedTagLabels.push(label);
        }
      }
    }

    const doc = prepareSearchDocument({
      title: prompt.title,
      usageNote: prompt.usageNote,
      categoryId: prompt.category,
      categoryLabel: categoryLabels?.get(prompt.category),
      tagIds: prompt.tags,
      tagLabels: resolvedTagLabels,
      contextTags: prompt.contextTags,
      fields: extractPromptFields(prompt.content),
    });

    const totalScore = scorePreparedDocument(doc, preparedTokens);
    if (totalScore > 0) {
      scoredMatches.push({ prompt, score: totalScore, index });
    }
  }

  if (preparedTokens.length > 0) {
    scoredMatches.sort((a, b) =>
      b.score !== a.score ? b.score - a.score : a.index - b.index,
    );
  }

  return scoredMatches.map((entry) => entry.prompt);
}
