import { Prompt } from "../domain/catalog";
import { extractPromptFields, renderPromptContent } from "../domain/fields";

export type PromptFieldValues = Readonly<Record<string, string>>;

export function getPromptFields(prompt: Prompt): readonly string[] {
  return extractPromptFields(prompt.content);
}

export function renderPrompt(
  prompt: Prompt,
  values: PromptFieldValues = {},
): string {
  return renderPromptContent(prompt.content, values);
}
