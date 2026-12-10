import { Prompt } from "../domain/catalog";
import { replaceFieldOccurrences } from "../domain/fields";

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
