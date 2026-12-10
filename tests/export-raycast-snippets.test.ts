import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { exportRaycastSnippets } from "../src/application/export-raycast-snippets";
import { loadCatalog } from "../src/application/load-catalog";
import { findFieldOccurrences } from "../src/domain/fields";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";

const VALID_CONFIG = {
  categories: [
    { id: "cadrage", label: "Comprendre et cadrer", order: 1 },
    { id: "investigation", label: "Investiguer", order: 2 },
  ],
  tags: [
    { id: "essentiel", label: "Essentiel" },
    { id: "sans-modif", label: "Sans modif" },
    { id: "session-neuve", label: "Session neuve" },
  ],
};

const tempDirs: string[] = [];

async function createTempCatalogDir(
  config: unknown,
  files: Record<string, string>,
): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "grimoire-export-"));
  tempDirs.push(dir);
  await writeFile(
    path.join(dir, "config.json"),
    JSON.stringify(config, null, 2),
    "utf8",
  );
  for (const [filename, content] of Object.entries(files)) {
    await writeFile(path.join(dir, filename), content, "utf8");
  }
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("Export Raycast Snippets JSON", () => {
  it("exports prompts as Raycast-compatible snippets ordered by Category order with {name, text, keyword}", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "debug.md": `---
keyword: "::debug"
title: "Debug par la cause racine"
category: "investigation"
usageNote: "Bug reproductible."
tags:
  - "essentiel"
---
Identifie la cause racine avant de corriger.
`,
      "explore.md": `---
keyword: "::explore"
title: "Explorer sans modifier"
category: "cadrage"
usageNote: "Avant d'agir."
tags:
  - "sans-modif"
---
Lis les fichiers concernés sans rien modifier.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const result = exportRaycastSnippets(catalog);

    expect(result.snippets).toEqual([
      {
        name: "Comprendre et cadrer · Explorer sans modifier",
        text: "Lis les fichiers concernés sans rien modifier.",
        keyword: "::explore",
      },
      {
        name: "Investiguer · Debug par la cause racine",
        text: "Identifie la cause racine avant de corriger.",
        keyword: "::debug",
      },
    ]);

    const parsedJson = JSON.parse(result.json) as unknown;
    expect(parsedJson).toEqual(result.snippets);
  });

  it("converts {{name}} fields outside Markdown code blocks into {argument name=\"name\"} while preserving code blocks and inline code", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "avec-champs-et-code.md": `---
keyword: "::code"
title: "Analyse avec exemple"
category: "investigation"
usageNote: "Prompt avec champs et code."
tags: []
---
Analyse {{fichier}} pour corriger {{erreur}} dans {{fichier}}.
Garde \`{{inline_ignore}}\` et \`\`{{double_backtick_ignore}}\`\` intacts.

\`\`\`yaml
template: "{{fenced_backtick_ignore}}"
\`\`\`

~~~ts
const raw = "{{fenced_tilde_ignore}}";
~~~

Vérifie ensuite {{cas_limite}} (et laisse {{Majuscule}} tel quel).
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const result = exportRaycastSnippets(catalog);

    expect(result.snippets).toHaveLength(1);
    expect(result.snippets[0]).toEqual({
      name: "Investiguer · Analyse avec exemple",
      keyword: "::code",
      text: `Analyse {argument name="fichier"} pour corriger {argument name="erreur"} dans {argument name="fichier"}.
Garde \`{{inline_ignore}}\` et \`\`{{double_backtick_ignore}}\`\` intacts.

\`\`\`yaml
template: "{{fenced_backtick_ignore}}"
\`\`\`

~~~ts
const raw = "{{fenced_tilde_ignore}}";
~~~

Vérifie ensuite {argument name="cas_limite"} (et laisse {{Majuscule}} tel quel).`,
    });
    expect(result.convertedFieldsCount).toBe(4);
  });

  it("exports the entire real embedded catalog of 50 Prompts into valid Raycast Snippets JSON", async () => {
    const embeddedDir = path.resolve(process.cwd(), "assets/prompts");
    const catalog = await loadCatalog(new FilesystemCatalogSource(embeddedDir));
    const result = exportRaycastSnippets(catalog);

    expect(result.snippets).toHaveLength(50);

    const parsed = JSON.parse(result.json) as Array<Record<string, unknown>>;
    expect(parsed).toHaveLength(50);

    let snippetsWithArguments = 0;
    for (const snippet of parsed) {
      expect(Object.keys(snippet).sort()).toEqual(["keyword", "name", "text"]);
      expect(typeof snippet.name).toBe("string");
      expect(typeof snippet.keyword).toBe("string");
      expect(typeof snippet.text).toBe("string");

      const text = snippet.text as string;
      expect(findFieldOccurrences(text)).toHaveLength(0);
      expect(text).not.toContain("{cursor}");
      if (/\{argument name="[a-z][a-z0-9_-]*"\}/.test(text)) {
        snippetsWithArguments++;
      }
    }

    expect(snippetsWithArguments).toBe(17);
    expect(result.convertedFieldsCount).toBe(17);
  });
});
