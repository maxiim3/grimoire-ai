import {
  normalizeForSearch,
  normalizeQueryTokens,
  tokenizeWords,
} from "./normalize";
import { SYNONYM_LOOKUP } from "./synonyms";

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
}

export interface PreparedSearchDocument {
  readonly fields: readonly PreparedWeightedField[];
  readonly combinedText: string;
}

export interface PreparedQueryToken {
  readonly token: string;
  readonly synonyms: readonly string[] | undefined;
  readonly allowTypo: boolean;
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
 * Precomputes normalized weighted fields for a Prompt once at load time.
 * Excludes rawContent intentionally for strict Raycast/Web parity and 10k-Prompt scale.
 *
 * Weights: title (6), contextTags (5), usageNote and Category (4), Tags (3), Fields (2).
 */
export function prepareSearchDocument(
  input: SearchablePromptInput,
): PreparedSearchDocument {
  const fields: PreparedWeightedField[] = [];
  const textParts: string[] = [];

  const push = (raw: string | undefined, weight: number): void => {
    if (!raw) {
      return;
    }
    const text = normalizeForSearch(raw).trim();
    if (text.length === 0) {
      return;
    }
    const words = tokenizeWords(text);
    const longWords: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const word = words[i]!;
      if (word.length >= 5) {
        longWords.push(word);
      }
    }
    fields.push({ text, words, longWords, weight });
    textParts.push(text);
  };

  push(input.title, 6);
  for (let i = 0; i < input.contextTags.length; i++) {
    push(input.contextTags[i], 5);
  }
  push(input.usageNote, 4);
  push(input.categoryId, 4);
  push(input.categoryLabel, 4);

  for (let i = 0; i < input.tagIds.length; i++) {
    push(input.tagIds[i], 3);
  }
  if (input.tagLabels) {
    for (let i = 0; i < input.tagLabels.length; i++) {
      push(input.tagLabels[i], 3);
    }
  }
  if (input.fields) {
    for (let i = 0; i < input.fields.length; i++) {
      push(input.fields[i], 2);
    }
  }

  return {
    fields,
    combinedText: textParts.join(" "),
  };
}

/**
 * Prepares query tokens once per search invocation, resolving synonym lists O(1).
 */
export function prepareQueryTokens(
  rawQuery: string,
): readonly PreparedQueryToken[] {
  const tokens = normalizeQueryTokens(rawQuery);
  const prepared = new Array<PreparedQueryToken>(tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    prepared[i] = {
      token,
      synonyms: SYNONYM_LOOKUP.get(token),
      allowTypo: token.length >= 5,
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
  const { token, synonyms, allowTypo } = queryToken;
  const fields = doc.fields;
  let bestScore = 0;

  // 1. Direct substring match (fast path via combinedText check)
  if (doc.combinedText.includes(token)) {
    for (let f = 0; f < fields.length; f++) {
      const field = fields[f]!;
      if (field.text.includes(token)) {
        const candidate = field.weight * 10;
        if (candidate > bestScore) {
          bestScore = candidate;
        }
      }
    }
  }

  // 2. Semantic synonym expansion match (word-boundary aware)
  if (synonyms) {
    for (let s = 0; s < synonyms.length; s++) {
      const synonym = synonyms[s]!;
      if (!doc.combinedText.includes(synonym)) {
        continue;
      }
      const shortSynonym = synonym.length < 4;
      for (let f = 0; f < fields.length; f++) {
        const field = fields[f]!;
        const candidate = field.weight * 7;
        if (candidate <= bestScore) {
          continue;
        }
        const words = field.words;
        let matched = false;
        for (let w = 0; w < words.length; w++) {
          const word = words[w]!;
          if (shortSynonym ? word === synonym : word.startsWith(synonym)) {
            matched = true;
            break;
          }
        }
        if (matched) {
          bestScore = candidate;
        }
      }
    }
  }

  if (bestScore > 0 || !allowTypo) {
    return bestScore;
  }

  // 3. Typo tolerance (Levenshtein distance <= 1 on words >= 5 chars)
  const tokenLen = token.length;
  for (let f = 0; f < fields.length; f++) {
    const field = fields[f]!;
    const candidate = field.weight * 4;
    if (candidate <= bestScore) {
      continue;
    }
    const longWords = field.longWords;
    for (let w = 0; w < longWords.length; w++) {
      const word = longWords[w]!;
      const diff = word.length - tokenLen;
      if (diff >= -1 && diff <= 1 && isWithinEditDistanceOne(token, word)) {
        bestScore = candidate;
        break;
      }
    }
  }

  return bestScore;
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
