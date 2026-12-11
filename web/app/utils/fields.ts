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

const STICKY_FIELD_PATTERN = /\{\{([a-z][a-z0-9_-]*)\}\}/y;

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
  onField?: (occurrence: FieldOccurrence) => void;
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
      STICKY_FIELD_PATTERN.lastIndex = cursor;
      const match = STICKY_FIELD_PATTERN.exec(content);
      if (match && match[1]) {
        callbacks.onField?.({
          name: match[1],
          start: cursor,
          end: cursor + match[0].length,
        });
        cursor += match[0].length;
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
    onField: (occurrence) => occurrences.push(occurrence),
  });
  return occurrences;
}

export function extractPromptFieldNames(content: string): readonly string[] {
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

export function substitutePromptFields(
  content: string,
  values?: FieldValues,
): string {
  const occurrences = findFieldOccurrences(content);
  if (occurrences.length === 0) {
    return content;
  }

  let rendered = "";
  let lastIndex = 0;

  for (const occurrence of occurrences) {
    rendered += content.slice(lastIndex, occurrence.start);
    const filledValue = getFilledFieldValue(values, occurrence.name);
    rendered +=
      filledValue !== undefined
        ? filledValue
        : content.slice(occurrence.start, occurrence.end);
    lastIndex = occurrence.end;
  }

  rendered += content.slice(lastIndex);
  return rendered;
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
    onField: (occurrence) => {
      pushText(occurrence.start);
      const raw = content.slice(occurrence.start, occurrence.end);
      const filledValue = getFilledFieldValue(values, occurrence.name);
      segments.push({
        kind: "field",
        name: occurrence.name,
        raw,
        display: filledValue ?? raw,
        isFilled: filledValue !== undefined,
      });
      lastIndex = occurrence.end;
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
