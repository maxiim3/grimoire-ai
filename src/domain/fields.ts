const FIELD_PATTERN = /\{\{([^{}]+)\}\}/g;

export function extractPromptFields(content: string): readonly string[] {
  const fields: string[] = [];
  const seen = new Set<string>();

  for (const match of content.matchAll(FIELD_PATTERN)) {
    const rawName = match[1];
    if (!rawName) {
      continue;
    }
    const name = rawName.trim();
    if (name.length > 0 && !seen.has(name)) {
      seen.add(name);
      fields.push(name);
    }
  }

  return fields;
}
