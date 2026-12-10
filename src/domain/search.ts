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

interface WeightedField {
  readonly text: string;
  readonly words: readonly string[];
  readonly weight: number;
}

/**
 * Offline FR/EN semantic synonym clusters for SDLC moments and developer intents.
 * Every term in a cluster expands to its peers during token scoring.
 */
const SEMANTIC_SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  [
    "revoir",
    "relire",
    "relecture",
    "revue",
    "review",
    "pr",
    "pull-request",
    "diff",
    "audit",
  ],
  [
    "bug",
    "plante",
    "crash",
    "erreur",
    "casse",
    "debug",
    "diagnostic",
    "incident",
    "stack-trace",
  ],
  [
    "lent",
    "lenteur",
    "perf",
    "performance",
    "latence",
    "optimiser",
    "optimisation",
    "bundle",
    "profiling",
    "memoire",
  ],
  [
    "nettoyer",
    "refacto",
    "refactoring",
    "simplifier",
    "dette",
    "legacy",
    "restructurer",
    "elaguer",
  ],
  [
    "test",
    "tests",
    "tester",
    "tdd",
    "qa",
    "couverture",
    "edge-cases",
    "reproduction",
  ],
  [
    "plan",
    "planifier",
    "archi",
    "architecture",
    "adr",
    "design",
    "roadmap",
    "decouper",
    "etapes",
  ],
  [
    "cadrer",
    "cadrage",
    "spec",
    "specification",
    "besoin",
    "flou",
    "clarifier",
    "reformuler",
  ],
  [
    "explorer",
    "decouvrir",
    "decouverte",
    "onboarding",
    "codebase",
    "repo",
    "impact",
    "dependances",
  ],
  [
    "securite",
    "securiser",
    "auth",
    "owasp",
    "vulnerabilite",
    "faille",
    "injection",
  ],
  [
    "ci",
    "pipeline",
    "build",
    "github-actions",
    "hook",
    "hooks",
    "automatiser",
    "cron",
    "nuit",
  ],
  [
    "bloque",
    "fatigue",
    "perdu",
    "reset",
    "clear",
    "repartir",
    "compact",
    "compacter",
    "handoff",
    "passation",
    "session",
  ],
  [
    "expliquer",
    "comprendre",
    "resumer",
    "synthese",
    "tldr",
    "doc",
    "diagramme",
    "schema",
    "visuel",
    "mermaid",
  ],
];

/**
 * Strips diacritics and lowercases text for accent- and case-insensitive matching.
 */
function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * Splits normalized text into word tokens while keeping hyphenated identifiers intact.
 */
function tokenizeWords(normalizedText: string): readonly string[] {
  return normalizedText.split(/[^a-z0-9-]+/).filter((word) => word.length > 0);
}

/**
 * Precomputed bidirectional lookup from each normalized term to its semantic peers.
 */
const SYNONYM_LOOKUP: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, Set<string>>();
  for (const cluster of SEMANTIC_SYNONYM_CLUSTERS) {
    const normalizedCluster = cluster.map(normalizeForSearch);
    for (const term of normalizedCluster) {
      let group = map.get(term);
      if (!group) {
        group = new Set<string>();
        map.set(term, group);
      }
      for (const peer of normalizedCluster) {
        if (peer !== term) {
          group.add(peer);
        }
      }
    }
  }
  return new Map([...map.entries()].map(([k, v]) => [k, [...v]]));
})();

/**
 * Returns true when `a` and `b` are within Levenshtein edit distance 1
 * (at most one insertion, deletion, or substitution).
 */
function isWithinEditDistanceOne(a: string, b: string): boolean {
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) {
    return false;
  }

  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }

    edits++;
    if (edits > 1) {
      return false;
    }

    if (a.length > b.length) {
      i++;
    } else if (b.length > a.length) {
      j++;
    } else {
      i++;
      j++;
    }
  }

  if (i < a.length || j < b.length) {
    edits++;
  }

  return edits <= 1;
}

/**
 * Scores a single normalized query token against a Prompt's weighted fields
 * across three tiers: direct substring (`weight * 10`), word-boundary semantic
 * synonym (`weight * 7`), and 1-edit typo fallback on words >= 5 chars (`weight * 4`).
 *
 * @returns Positive relevance score, or `0` when the token does not match.
 */
function scoreTokenAgainstFields(
  token: string,
  fields: readonly WeightedField[],
): number {
  let bestScore = 0;

  // 1. Direct substring match
  for (const field of fields) {
    if (field.text.includes(token)) {
      bestScore = Math.max(bestScore, field.weight * 10);
    }
  }

  // 2. Semantic synonym expansion match (word-boundary aware to avoid short substring false positives)
  const synonyms = SYNONYM_LOOKUP.get(token);
  if (synonyms) {
    for (const synonym of synonyms) {
      for (const field of fields) {
        const matched =
          synonym.length < 4
            ? field.words.includes(synonym)
            : field.words.some((word) => word.startsWith(synonym));
        if (matched) {
          bestScore = Math.max(bestScore, field.weight * 7);
        }
      }
    }
  }

  if (bestScore > 0 || token.length < 5) {
    return bestScore;
  }

  // 3. Typo tolerance (Levenshtein distance <= 1 on words >= 5 chars)
  for (const field of fields) {
    for (const word of field.words) {
      if (word.length >= 5 && isWithinEditDistanceOne(token, word)) {
        bestScore = Math.max(bestScore, field.weight * 4);
      }
    }
  }

  return bestScore;
}

/**
 * Projects a Prompt into normalized searchable fields ordered by relevance weight:
 * title (5), usageNote and Category (4), Tags and Context tags (3), content (1).
 */
function buildWeightedFields(
  prompt: Prompt,
  categoryLabels?: ReadonlyMap<CategoryId, string>,
  tagLabels?: ReadonlyMap<TagId, string>,
): readonly WeightedField[] {
  const fields: WeightedField[] = [];
  const push = (raw: string, weight: number) => {
    const text = normalizeForSearch(raw);
    if (text.length > 0) {
      fields.push({ text, words: tokenizeWords(text), weight });
    }
  };

  push(prompt.title, 5);
  push(prompt.usageNote, 4);
  push(prompt.category, 4);

  const resolvedCategoryLabel = categoryLabels?.get(prompt.category);
  if (resolvedCategoryLabel) {
    push(resolvedCategoryLabel, 4);
  }

  for (const tag of prompt.tags) {
    push(tag, 3);
    const label = tagLabels?.get(tag);
    if (label) {
      push(label, 3);
    }
  }

  for (const contextTag of prompt.contextTags) {
    push(contextTag, 3);
  }

  push(prompt.content, 1);
  return fields;
}

/**
 * Filters and ranks Prompts using offline semantic matching (multi-token AND,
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

  const normalizedQuery = normalizeForSearch((criteria.query ?? "").trim());
  const queryTokens =
    normalizedQuery.length > 0 ? normalizedQuery.split(/\s+/) : [];
  const { categoryId, tagId } = criteria;
  const categoryLabels = options?.categoryLabels;
  const tagLabels = options?.tagLabels;

  if (queryTokens.length === 0 && !categoryId && !tagId) {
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

    if (queryTokens.length === 0) {
      scoredMatches.push({ prompt, score: 0, index });
      continue;
    }

    const weightedFields = buildWeightedFields(
      prompt,
      categoryLabels,
      tagLabels,
    );

    let totalScore = 0;
    let allTokensMatched = true;

    for (const token of queryTokens) {
      const tokenScore = scoreTokenAgainstFields(token, weightedFields);
      if (tokenScore === 0) {
        allTokensMatched = false;
        break;
      }
      totalScore += tokenScore;
    }

    if (allTokensMatched) {
      scoredMatches.push({ prompt, score: totalScore, index });
    }
  }

  if (queryTokens.length > 0) {
    scoredMatches.sort((a, b) =>
      b.score !== a.score ? b.score - a.score : a.index - b.index,
    );
  }

  return scoredMatches.map((entry) => entry.prompt);
}
