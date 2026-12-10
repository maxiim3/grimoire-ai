import { describe, expect, it } from "vitest";
import {
  formatFieldLabel,
  formatPromptPreviewMarkdown,
} from "../src/ui/prompt-presentation";

describe("Prompt presentation helpers", () => {
  it("formats preview markdown with title, blockquote usageNote, and highlights {{field}} outside code blocks", () => {
    const markdown = formatPromptPreviewMarkdown({
      title: "Diagnostic de bug",
      usageNote: "Bug reproductible avec stack trace.",
      content: [
        "Analyse {{fichier_cible}} pour corriger {{erreur}}.",
        "",
        "Ne touche pas `{{inline_ignore}}` ni :",
        "",
        "```ts",
        'const x = "{{fenced_ignore}}";',
        "```",
      ].join("\n"),
    });

    expect(markdown).toBe(
      [
        "## Diagnostic de bug",
        "",
        "> Bug reproductible avec stack trace.",
        "",
        "---",
        "",
        "Analyse `{{fichier_cible}}` pour corriger `{{erreur}}`.",
        "",
        "Ne touche pas `{{inline_ignore}}` ni :",
        "",
        "```ts",
        'const x = "{{fenced_ignore}}";',
        "```",
      ].join("\n"),
    );
  });

  it("humanizes field slugs into readable form labels", () => {
    expect(formatFieldLabel("erreur_critique")).toBe("Erreur critique");
    expect(formatFieldLabel("fichier-cible")).toBe("Fichier cible");
    expect(formatFieldLabel("contexte")).toBe("Contexte");
  });
});
