export interface FieldOccurrence {
  readonly name: string;
  readonly start: number;
  readonly end: number;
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

function scanDoubleBracesOutsideCodeBlocks(
  content: string,
  visitDoubleBrace: (cursor: number) => number,
): void {
  let cursor = 0;
  let atLineStart = true;

  while (cursor < content.length) {
    if (atLineStart) {
      const fencedEnd = tryConsumeFencedCodeBlock(content, cursor);
      if (fencedEnd !== -1) {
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
      cursor = spanEnd !== -1 ? spanEnd : runEnd;
      atLineStart = false;
      continue;
    }

    if (content[cursor] === "{" && content[cursor + 1] === "{") {
      const consumedLength = visitDoubleBrace(cursor);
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

  scanDoubleBracesOutsideCodeBlocks(content, (cursor) => {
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
  });

  return occurrences;
}

export function findMalformedFieldTokens(content: string): readonly string[] {
  const malformed: string[] = [];

  scanDoubleBracesOutsideCodeBlocks(content, (cursor) => {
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
  });

  return malformed;
}

export interface ReplacedFieldOccurrences {
  readonly content: string;
  readonly replacedCount: number;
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
    const hasValue = Object.prototype.hasOwnProperty.call(
      values,
      occurrence.name,
    );
    const rawValue = hasValue ? values[occurrence.name] : undefined;
    if (typeof rawValue !== "string" || rawValue.trim().length === 0) {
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
