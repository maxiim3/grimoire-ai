import {
  normalizeForSearch,
  normalizeQueryTokens,
  tokenizeWords,
} from "./normalize";
import {
  computeSynonymClusterMask,
  SYNONYM_CLUSTER_BIT_BY_TERM,
} from "./synonyms";

export interface SearchablePromptInput {
  readonly title: string;
  readonly usageNote: string;
  readonly categoryId: string;
  readonly categoryLabel?: string;
  readonly tagIds: readonly string[];
  readonly tagLabels?: readonly string[];
  readonly contextTags: readonly string[];
  readonly fields?: readonly string[];
}

export interface PreparedWeightedField {
  readonly text: string;
  readonly words: readonly string[];
  readonly longWords: readonly string[];
  readonly weight: number;
  readonly synonymMask: number;
  readonly longWordLenMask: number;
}

export interface PreparedSearchDocument {
  readonly fields: readonly PreparedWeightedField[];
  readonly combinedText: string;
  readonly synonymMask: number;
  readonly longWordLenMask: number;
}

export interface PreparedQueryToken {
  readonly token: string;
  readonly clusterBit: number;
  readonly allowTypo: boolean;
  readonly typoLenMask: number;
}

function lengthBit(len: number): number {
  return 1 << (len >= 31 ? 31 : len);
}

/**
 * Returns true when `a` and `b` are within Levenshtein edit distance 1
 * (at most one insertion, deletion, or substitution).
 */
export function isWithinEditDistanceOne(a: string, b: string): boolean {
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
 * Precomputes normalized weighted fields (grouped by weight tier for O(1) scans)
 * and synonym/length bitmasks for a Prompt once at load time.
 * Excludes rawContent intentionally for strict Raycast/Web parity and 10k-Prompt scale.
 *
 * Weights: title (6), contextTags (5), usageNote and Category (4), Tags (3), Fields (2).
 */
export function prepareSearchDocument(
  input: SearchablePromptInput,
): PreparedSearchDocument {
  const fields: PreparedWeightedField[] = [];
  const textParts: string[] = [];
  let docSynonymMask = 0;
  let docLongWordLenMask = 0;

  const pushGroup = (
    raws: readonly (string | undefined)[],
    weight: number,
  ): void => {
    const parts: string[] = [];
    for (let i = 0; i < raws.length; i++) {
      const raw = raws[i];
      if (!raw) {
        continue;
      }
      const norm = normalizeForSearch(raw).trim();
      if (norm.length > 0) {
        parts.push(norm);
      }
    }
    if (parts.length === 0) {
      return;
    }
    const text = parts.join(" ");
    const words = tokenizeWords(text);
    const longWords: string[] = [];
    let fieldLongWordLenMask = 0;
    for (let i = 0; i < words.length; i++) {
      const word = words[i]!;
      if (word.length >= 5) {
        longWords.push(word);
        fieldLongWordLenMask |= lengthBit(word.length);
      }
    }
    const fieldSynonymMask = computeSynonymClusterMask(words);
    docSynonymMask |= fieldSynonymMask;
    docLongWordLenMask |= fieldLongWordLenMask;

    fields.push({
      text,
      words,
      longWords,
      weight,
      synonymMask: fieldSynonymMask,
      longWordLenMask: fieldLongWordLenMask,
    });
    textParts.push(text);
  };

  pushGroup([input.title], 6);
  pushGroup(input.contextTags, 5);
  pushGroup([input.usageNote, input.categoryId, input.categoryLabel], 4);
  pushGroup(
    input.tagLabels ? [...input.tagIds, ...input.tagLabels] : input.tagIds,
    3,
  );
  if (input.fields && input.fields.length > 0) {
    pushGroup(input.fields, 2);
  }

  return {
    fields,
    combinedText: textParts.join(" "),
    synonymMask: docSynonymMask,
    longWordLenMask: docLongWordLenMask,
  };
}

/**
 * Prepares query tokens once per search invocation, resolving synonym cluster bitmasks O(1).
 */
export function prepareQueryTokens(
  rawQuery: string,
): readonly PreparedQueryToken[] {
  const tokens = normalizeQueryTokens(rawQuery);
  const prepared = new Array<PreparedQueryToken>(tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const len = token.length;
    const allowTypo = len >= 5;
    prepared[i] = {
      token,
      clusterBit: SYNONYM_CLUSTER_BIT_BY_TERM.get(token) ?? 0,
      allowTypo,
      typoLenMask: allowTypo
        ? lengthBit(len - 1) | lengthBit(len) | lengthBit(len + 1)
        : 0,
    };
  }
  return prepared;
}

/**
 * Scores a single prepared query token against a prepared document across three tiers:
 * direct substring (`weight * 10`), word-boundary semantic synonym (`weight * 7`),
 * and 1-edit typo fallback on words >= 5 chars (`weight * 4`).
 *
 * Returns positive relevance score, or `0` when the token does not match.
 */
export function scorePreparedToken(
  queryToken: PreparedQueryToken,
  doc: PreparedSearchDocument,
): number {
  const { token, clusterBit, allowTypo, typoLenMask } = queryToken;
  const fields = doc.fields;
  let bestScore = 0;

  // 1. Direct substring match (fast path via combinedText check; fields ordered by weight DESC)
  if (doc.combinedText.includes(token)) {
    for (let f = 0; f < fields.length; f++) {
      const field = fields[f]!;
      if (field.text.includes(token)) {
        bestScore = field.weight * 10;
        break;
      }
    }
  }

  // 2. Semantic synonym expansion match via precomputed cluster bitmask (O(1))
  if (clusterBit !== 0 && (doc.synonymMask & clusterBit) !== 0) {
    for (let f = 0; f < fields.length; f++) {
      const field = fields[f]!;
      const candidate = field.weight * 7;
      if (candidate <= bestScore) {
        break;
      }
      if ((field.synonymMask & clusterBit) !== 0) {
        bestScore = candidate;
        break;
      }
    }
  }

  if (bestScore > 0 || !allowTypo) {
    return bestScore;
  }

  // 3. Typo tolerance (Levenshtein distance <= 1 on words >= 5 chars, length-bitmask guarded)
  if ((doc.longWordLenMask & typoLenMask) === 0) {
    return 0;
  }

  const tokenLen = token.length;
  for (let f = 0; f < fields.length; f++) {
    const field = fields[f]!;
    if ((field.longWordLenMask & typoLenMask) === 0) {
      continue;
    }
    const longWords = field.longWords;
    for (let w = 0; w < longWords.length; w++) {
      const word = longWords[w]!;
      const diff = word.length - tokenLen;
      if (diff >= -1 && diff <= 1 && isWithinEditDistanceOne(token, word)) {
        return field.weight * 4;
      }
    }
  }

  return 0;
}

/**
 * Scores a prepared document against all prepared query tokens (AND logic).
 * Returns total positive score when all tokens match, or `0` if any token fails.
 */
export function scorePreparedDocument(
  doc: PreparedSearchDocument,
  queryTokens: readonly PreparedQueryToken[],
): number {
  let totalScore = 0;
  for (let i = 0; i < queryTokens.length; i++) {
    const tokenScore = scorePreparedToken(queryTokens[i]!, doc);
    if (tokenScore === 0) {
      return 0;
    }
    totalScore += tokenScore;
  }
  return totalScore;
}
