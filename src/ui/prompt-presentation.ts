import { Category, Prompt } from "../domain/catalog";
import { replaceFieldOccurrences } from "../domain/fields";

export interface PromptCategorySection {
  readonly category: Category;
  readonly prompts: readonly Prompt[];
}

/**
 * Formats a Prompt's Markdown preview with its title, non-truncated Usage note,
 * and `{{field}}` tokens highlighted as inline code outside Markdown code blocks.
 */
export function formatPromptPreviewMarkdown(
  prompt: Pick<Prompt, "title" | "usageNote" | "content">,
): string {
  const { content: highlightedContent } = replaceFieldOccurrences(
    prompt.content,
    (occurrence) => `\`{{${occurrence.name}}}\``,
  );

  return [
    `## ${prompt.title}`,
    "",
    `> ${prompt.usageNote}`,
    "",
    "---",
    "",
    highlightedContent,
  ].join("\n");
}

/**
 * Converts a Field slug (e.g. `erreur_critique` or `fichier-cible`) into a
 * human-readable form label (`Erreur critique`, `Fichier cible`).
 */
export function formatFieldLabel(fieldName: string): string {
  const words = fieldName.split(/[_-]+/).filter((word) => word.length > 0);
  const [first, ...rest] = words;
  if (!first) {
    return fieldName;
  }
  const capitalizedFirst = first.charAt(0).toUpperCase() + first.slice(1);
  return [capitalizedFirst, ...rest].join(" ");
}

/**
 * Groups Prompts by ordered SDLC Categories while preserving input order
 * (e.g. frecency) within each Category and omitting empty Categories.
 */
export function groupPromptsByCategory(
  prompts: readonly Prompt[],
  categories: readonly Category[],
): readonly PromptCategorySection[] {
  const buckets = new Map<string, Prompt[]>();
  for (const prompt of prompts) {
    let list = buckets.get(prompt.category);
    if (!list) {
      list = [];
      buckets.set(prompt.category, list);
    }
    list.push(prompt);
  }

  const sections: PromptCategorySection[] = [];
  for (const category of categories) {
    const categoryPrompts = buckets.get(category.id);
    if (categoryPrompts && categoryPrompts.length > 0) {
      sections.push({ category, prompts: categoryPrompts });
    }
  }
  return sections;
}
