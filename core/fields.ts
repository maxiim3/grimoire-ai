export interface FieldOccurrence {
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

export type FieldValues = Readonly<Record<string, string | undefined>>;

export type PromptTextSegment =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "code"; readonly value: string }
  | {
      readonly kind: "field";
      readonly name: string;
      readonly raw: string;
      readonly display: string;
      readonly isFilled: boolean;
    };

export interface ReplacedFieldOccurrences {
  readonly content: string;
  readonly replacedCount: number;
}

export class MissingPromptFieldsError extends Error {
  readonly missingFields: readonly string[];

  constructor(missingFields: readonly string[]) {
    const formatted = missingFields.map((field) => `{{${field}}}`).join(", ");
    super(
      missingFields.length === 1
        ? `Champ requis manquant ou vide : ${formatted}.`
        : `Champs requis manquants ou vides : ${formatted}.`,
    );
    this.name = "MissingPromptFieldsError";
    this.missingFields = missingFields;
  }
}

const STICKY_FIELD_PATTERN = /\{\{([a-z][a-z0-9_-]*)\}\}/y;
const STICKY_DOUBLE_BRACE_TOKEN_PATTERN = /\{\{[^}]*\}\}/y;

function getFilledFieldValue(
  values: FieldValues | undefined,
  fieldName: string,
): string | undefined {
  if (!values || !Object.prototype.hasOwnProperty.call(values, fieldName)) {
    return undefined;
  }
  const value = values[fieldName];
  if (typeof value !== "string" || value.trim().length === 0) {
    return undefined;
  }
  return value;
}

function findLineEnd(content: string, from: number): number {
  const newlineIndex = content.indexOf("\n", from);
  return newlineIndex === -1 ? content.length : newlineIndex;
}

function isClosingFenceLine(
  content: string,
  lineStart: number,
  lineEnd: number,
  fenceChar: string,
  minFenceLength: number,
): boolean {
  let index = lineStart;
  let leadingSpaces = 0;
  while (index < lineEnd && leadingSpaces < 3 && content[index] === " ") {
    index++;
    leadingSpaces++;
  }

  let count = 0;
  while (index < lineEnd && content[index] === fenceChar) {
    index++;
    count++;
  }

  if (count < minFenceLength) {
    return false;
  }

  while (index < lineEnd) {
    const ch = content[index];
    if (ch !== " " && ch !== "\t" && ch !== "\r") {
      return false;
    }
    index++;
  }

  return true;
}

function tryConsumeFencedCodeBlock(content: string, lineStart: number): number {
  const lineEnd = findLineEnd(content, lineStart);
  let index = lineStart;
  let leadingSpaces = 0;

  while (index < lineEnd && leadingSpaces < 3 && content[index] === " ") {
    index++;
    leadingSpaces++;
  }

  const fenceChar = content[index];
  if (fenceChar !== "`" && fenceChar !== "~") {
    return -1;
  }

  let fenceLength = 0;
  while (index < lineEnd && content[index] === fenceChar) {
    index++;
    fenceLength++;
  }

  if (fenceLength < 3) {
    return -1;
  }

  if (fenceChar === "`" && content.slice(index, lineEnd).includes("`")) {
    return -1;
  }

  let cursor = lineEnd < content.length ? lineEnd + 1 : content.length;
  while (cursor < content.length) {
    const nextLineEnd = findLineEnd(content, cursor);
    const closed = isClosingFenceLine(
      content,
      cursor,
      nextLineEnd,
      fenceChar,
      fenceLength,
    );
    cursor = nextLineEnd < content.length ? nextLineEnd + 1 : content.length;
    if (closed) {
      break;
    }
  }

  return cursor;
}

function findInlineCodeSpanEnd(
  content: string,
  openEnd: number,
  tickLength: number,
): number {
  let cursor = openEnd;
  while (cursor < content.length) {
    if (content[cursor] === "`") {
      let runEnd = cursor;
      while (runEnd < content.length && content[runEnd] === "`") {
        runEnd++;
      }
      if (runEnd - cursor === tickLength) {
        return runEnd;
      }
      cursor = runEnd;
    } else {
      cursor++;
    }
  }
  return -1;
}

interface ScanCallbacks {
  onCode?: (start: number, end: number) => void;
  onDoubleBrace?: (cursor: number) => number;
}

function scanPromptContent(content: string, callbacks: ScanCallbacks): void {
  let cursor = 0;
  let atLineStart = true;

  while (cursor < content.length) {
    if (atLineStart) {
      const fencedEnd = tryConsumeFencedCodeBlock(content, cursor);
      if (fencedEnd !== -1) {
        callbacks.onCode?.(cursor, fencedEnd);
        cursor = fencedEnd;
        atLineStart = true;
        continue;
      }
    }

    if (content[cursor] === "`") {
      let runEnd = cursor;
      while (runEnd < content.length && content[runEnd] === "`") {
        runEnd++;
      }
      const tickLength = runEnd - cursor;
      const spanEnd = findInlineCodeSpanEnd(content, runEnd, tickLength);
      if (spanEnd !== -1) {
        callbacks.onCode?.(cursor, spanEnd);
        cursor = spanEnd;
      } else {
        cursor = runEnd;
      }
      atLineStart = false;
      continue;
    }

    if (content[cursor] === "{" && content[cursor + 1] === "{") {
      const consumedLength = callbacks.onDoubleBrace?.(cursor) ?? 0;
      if (consumedLength > 0) {
        cursor += consumedLength;
        atLineStart = false;
        continue;
      }
    }

    atLineStart = content[cursor] === "\n";
    cursor++;
  }
}

export function findFieldOccurrences(
  content: string,
): readonly FieldOccurrence[] {
  const occurrences: FieldOccurrence[] = [];

  scanPromptContent(content, {
    onDoubleBrace: (cursor) => {
      STICKY_FIELD_PATTERN.lastIndex = cursor;
      const match = STICKY_FIELD_PATTERN.exec(content);
      if (match && match[1]) {
        occurrences.push({
          name: match[1],
          start: cursor,
          end: cursor + match[0].length,
        });
        return match[0].length;
      }
      return 0;
    },
  });

  return occurrences;
}

export function findMalformedFieldTokens(content: string): readonly string[] {
  const malformed: string[] = [];

  scanPromptContent(content, {
    onDoubleBrace: (cursor) => {
      STICKY_FIELD_PATTERN.lastIndex = cursor;
      const validMatch = STICKY_FIELD_PATTERN.exec(content);
      if (validMatch) {
        return validMatch[0].length;
      }

      STICKY_DOUBLE_BRACE_TOKEN_PATTERN.lastIndex = cursor;
      const rawMatch = STICKY_DOUBLE_BRACE_TOKEN_PATTERN.exec(content);
      if (rawMatch) {
        malformed.push(rawMatch[0]);
        return rawMatch[0].length;
      }

      return 0;
    },
  });

  return malformed;
}

export function replaceFieldOccurrences(
  content: string,
  replacer: (occurrence: FieldOccurrence) => string,
  occurrences: readonly FieldOccurrence[] = findFieldOccurrences(content),
): ReplacedFieldOccurrences {
  if (occurrences.length === 0) {
    return { content, replacedCount: 0 };
  }

  let rendered = "";
  let lastIndex = 0;

  for (const occurrence of occurrences) {
    rendered += content.slice(lastIndex, occurrence.start);
    rendered += replacer(occurrence);
    lastIndex = occurrence.end;
  }

  rendered += content.slice(lastIndex);
  return {
    content: rendered,
    replacedCount: occurrences.length,
  };
}

export function extractPromptFields(content: string): readonly string[] {
  const fields: string[] = [];
  const seen = new Set<string>();

  for (const occurrence of findFieldOccurrences(content)) {
    if (!seen.has(occurrence.name)) {
      seen.add(occurrence.name);
      fields.push(occurrence.name);
    }
  }

  return fields;
}

export const extractPromptFieldNames = extractPromptFields;

export function renderPromptContent(
  content: string,
  values: Readonly<Record<string, string>>,
): string {
  const occurrences = findFieldOccurrences(content);
  if (occurrences.length === 0) {
    return content;
  }

  const missingFields: string[] = [];
  const seenMissing = new Set<string>();

  for (const occurrence of occurrences) {
    const filledValue = getFilledFieldValue(values, occurrence.name);
    if (filledValue === undefined) {
      if (!seenMissing.has(occurrence.name)) {
        seenMissing.add(occurrence.name);
        missingFields.push(occurrence.name);
      }
    }
  }

  if (missingFields.length > 0) {
    throw new MissingPromptFieldsError(missingFields);
  }

  return replaceFieldOccurrences(
    content,
    (occurrence) => values[occurrence.name] ?? "",
    occurrences,
  ).content;
}

export function substitutePromptFields(
  content: string,
  values?: FieldValues,
): string {
  const occurrences = findFieldOccurrences(content);
  if (occurrences.length === 0) {
    return content;
  }

  return replaceFieldOccurrences(
    content,
    (occurrence) => {
      const filledValue = getFilledFieldValue(values, occurrence.name);
      return filledValue !== undefined
        ? filledValue
        : content.slice(occurrence.start, occurrence.end);
    },
    occurrences,
  ).content;
}

export function tokenizePromptContent(
  content: string,
  values?: FieldValues,
): readonly PromptTextSegment[] {
  if (content.length === 0) {
    return [];
  }

  const segments: PromptTextSegment[] = [];
  let lastIndex = 0;

  const pushText = (end: number): void => {
    if (end > lastIndex) {
      segments.push({ kind: "text", value: content.slice(lastIndex, end) });
    }
  };

  scanPromptContent(content, {
    onCode: (start, end) => {
      pushText(start);
      segments.push({ kind: "code", value: content.slice(start, end) });
      lastIndex = end;
    },
    onDoubleBrace: (cursor) => {
      STICKY_FIELD_PATTERN.lastIndex = cursor;
      const match = STICKY_FIELD_PATTERN.exec(content);
      if (match && match[1]) {
        const end = cursor + match[0].length;
        pushText(cursor);
        const raw = content.slice(cursor, end);
        const filledValue = getFilledFieldValue(values, match[1]);
        segments.push({
          kind: "field",
          name: match[1],
          raw,
          display: filledValue ?? raw,
          isFilled: filledValue !== undefined,
        });
        lastIndex = end;
        return match[0].length;
      }
      return 0;
    },
  });

  pushText(content.length);
  return segments;
}

export function formatUnfilledFieldsNotice(
  unfilledCount: number,
): string | null {
  if (unfilledCount <= 0) {
    return null;
  }
  if (unfilledCount === 1) {
    return "1 Field brut conservé";
  }
  return `${unfilledCount} Fields bruts conservés`;
}
