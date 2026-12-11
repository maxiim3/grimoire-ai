import { describe, expect, it } from "vitest";
import { getCopyPayload } from "../app/utils/catalog";
import {
  extractPromptFieldNames,
  formatUnfilledFieldsNotice,
  substitutePromptFields,
  tokenizePromptContent,
} from "../app/utils/fields";

describe("extractPromptFieldNames", () => {
  it("extracts unique valid Field names in order of appearance and ignores malformed tokens", () => {
    const content = [
      "Analyse {{cible}} puis compare {{cible}} avec {{module_2}} et {{zone-critique}}.",
      "Ignore {{UPPER}}, {{123}}, {{a b}}, {{}}, et {{_leading}}.",
    ].join("\n");

    expect(extractPromptFieldNames(content)).toEqual([
      "cible",
      "module_2",
      "zone-critique",
    ]);
  });

  it("ignores {{...}} inside inline code spans and fenced code blocks, while handling unmatched backticks", () => {
    const content = [
      "Avant {{premier}} et code inline `{{inline_simple}}` puis ``{{inline_double}}``.",
      "Un backtick orphelin ` ne masque pas {{apres_orphelin}}.",
      "```ts",
      "const a = '{{fenced_backtick}}';",
      "```",
      "   ~~~yaml",
      "key: {{fenced_tilde}}",
      "   ~~~",
      "````md",
      "```",
      "{{nested_inside_4_ticks}}",
      "```",
      "````",
      "Fin {{dernier}}.",
      "```",
      "{{unclosed_fence_to_eof}}",
    ].join("\n");

    expect(extractPromptFieldNames(content)).toEqual([
      "premier",
      "apres_orphelin",
      "dernier",
    ]);
  });
});

describe("substitutePromptFields", () => {
  it("replaces all non-code occurrences of filled Fields and preserves unfilled or whitespace-only Fields as raw {{name}}", () => {
    const content = [
      "Analyse {{cible}} et liste les dépendances de {{cible}}.",
      "Compare avec {{secondaire}} et {{vide}} et {{espaces}}.",
      "Conserve `{{cible}}` dans le code inline.",
      "```ts",
      "const ref = '{{cible}}';",
      "```",
      "Conserve aussi {{MALFORME}}.",
    ].join("\n");

    const rendered = substitutePromptFields(content, {
      cible: "src/domain/fields.ts",
      vide: "",
      espaces: "   \t\n ",
    });

    expect(rendered).toBe(
      [
        "Analyse src/domain/fields.ts et liste les dépendances de src/domain/fields.ts.",
        "Compare avec {{secondaire}} et {{vide}} et {{espaces}}.",
        "Conserve `{{cible}}` dans le code inline.",
        "```ts",
        "const ref = '{{cible}}';",
        "```",
        "Conserve aussi {{MALFORME}}.",
      ].join("\n"),
    );
  });

  it("performs single-pass substitution without re-expanding {{...}} inside user values and ignores Object.prototype keys", () => {
    const content = "Premier {{a}}, second {{b}}, proto {{constructor}}.";

    const rendered = substitutePromptFields(content, {
      a: "{{b}}",
      b: "REMPLACÉ",
    });

    expect(rendered).toBe(
      "Premier {{b}}, second REMPLACÉ, proto {{constructor}}.",
    );
  });
});

describe("tokenizePromptContent", () => {
  it("tokenizes plain text, inline/fenced code, and filled/unfilled Fields into safe render segments", () => {
    const content = [
      "Analyse {{cible}} puis {{autre}} avec `{{inline}}`.",
      "```ts",
      "const x = '{{fenced}}';",
      "```",
      "Répète {{cible}} et <b>HTML brut</b>.",
    ].join("\n");

    const segments = tokenizePromptContent(content, {
      cible: "auth.ts",
      autre: "   ",
    });

    expect(segments).toEqual([
      { kind: "text", value: "Analyse " },
      {
        kind: "field",
        name: "cible",
        raw: "{{cible}}",
        display: "auth.ts",
        isFilled: true,
      },
      { kind: "text", value: " puis " },
      {
        kind: "field",
        name: "autre",
        raw: "{{autre}}",
        display: "{{autre}}",
        isFilled: false,
      },
      { kind: "text", value: " avec " },
      { kind: "code", value: "`{{inline}}`" },
      { kind: "text", value: ".\n" },
      { kind: "code", value: "```ts\nconst x = '{{fenced}}';\n```\n" },
      { kind: "text", value: "Répète " },
      {
        kind: "field",
        name: "cible",
        raw: "{{cible}}",
        display: "auth.ts",
        isFilled: true,
      },
      { kind: "text", value: " et <b>HTML brut</b>." },
    ]);

    const joined = segments
      .map((segment) =>
        segment.kind === "field" ? segment.display : segment.value,
      )
      .join("");
    expect(joined).toBe(
      substitutePromptFields(content, { cible: "auth.ts", autre: "   " }),
    );
  });

  it("returns an empty array for empty content and handles truncated preview with unclosed fence safely", () => {
    expect(tokenizePromptContent("")).toEqual([]);

    const truncatedPreview = "Début {{cible}}\n```ts\nconst x = '{{ignore}}…";
    expect(tokenizePromptContent(truncatedPreview)).toEqual([
      { kind: "text", value: "Début " },
      {
        kind: "field",
        name: "cible",
        raw: "{{cible}}",
        display: "{{cible}}",
        isFilled: false,
      },
      { kind: "text", value: "\n" },
      { kind: "code", value: "```ts\nconst x = '{{ignore}}…" },
    ]);
  });
});

describe("getCopyPayload with optional Field values", () => {
  it("substitutes filled Fields while preserving unfilled Fields and code examples in full rawContent", () => {
    const rawContent = [
      "Analyse {{cible}} et {{autre}}.",
      "Référence à `{{cible}}` inchangée.",
      "Revérifie {{cible}}.",
    ].join("\n");

    expect(getCopyPayload({ rawContent })).toBe(rawContent);
    expect(
      getCopyPayload({ rawContent }, { cible: "src/app.ts", autre: "" }),
    ).toBe(
      [
        "Analyse src/app.ts et {{autre}}.",
        "Référence à `{{cible}}` inchangée.",
        "Revérifie src/app.ts.",
      ].join("\n"),
    );
  });
});

describe("formatUnfilledFieldsNotice", () => {
  it("formats singular and plural unfilled Field counts and returns null for 0", () => {
    expect(formatUnfilledFieldsNotice(0)).toBeNull();
    expect(formatUnfilledFieldsNotice(1)).toBe("1 Field brut conservé");
    expect(formatUnfilledFieldsNotice(3)).toBe("3 Fields bruts conservés");
  });
});
