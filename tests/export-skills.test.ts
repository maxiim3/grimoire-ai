import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import {
  exportSkills,
  GRIMOIRE_SKILL_MARKER,
  parseExportSkillsOutputDir,
  writeExportedSkills,
} from "../src/application/export-skills";
import { loadCatalog } from "../src/application/load-catalog";
import { Catalog } from "../src/domain/catalog";
import { findFieldOccurrences } from "../src/domain/fields";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";
import { createTempCatalogFactory } from "./helpers/temp-catalog";

const VALID_CONFIG = {
  categories: [
    { id: "cadrage", label: "Cadrage", order: 1 },
    { id: "debug", label: "Debug & Perf", order: 2 },
  ],
  tags: [
    { id: "essentiel", label: "Essentiel" },
    { id: "sans-modif", label: "Sans modif" },
    { id: "session-neuve", label: "Session neuve" },
    { id: "skill", label: "Skill" },
  ],
};

const { createTempCatalogDir, cleanup } = createTempCatalogFactory(
  "grimoire-export-skills-",
);

afterEach(cleanup);

function parseSkillFrontmatter(markdown: string): {
  frontmatter: Record<string, unknown>;
  body: string;
} {
  const match = markdown.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match || match[1] === undefined || match[2] === undefined) {
    throw new Error("Frontmatter YAML invalide dans SKILL.md");
  }
  return {
    frontmatter: parseYaml(match[1]) as Record<string, unknown>,
    body: match[2],
  };
}

describe("Export Agent Skills (SKILL.md)", () => {
  it("exports only Prompts tagged with 'skill' and generates valid frontmatter with name=id and description", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "debug-root-cause.md": `---
title: "Debug par la cause racine"
category: "debug"
usageNote: "Diagnostique la cause racine sur un bug reproductible."
tags:
  - "essentiel"
  - "skill"
---
Identifie la cause racine avant de corriger.
`,
      "template-only.md": `---
title: "Gabarit simple"
category: "cadrage"
usageNote: "Template à remplir."
tags:
  - "essentiel"
---
Besoin : {{besoin}}
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const result = exportSkills(catalog);

    expect(result.skills).toHaveLength(1);
    const skill = result.skills[0]!;
    expect(skill.id).toBe("debug-root-cause");
    expect(skill.relativePath).toBe("debug-root-cause/SKILL.md");
    expect(skill.name).toBe("debug-root-cause");
    expect(skill.description).toBe(
      "Debug par la cause racine — Diagnostique la cause racine sur un bug reproductible.",
    );
    expect(skill.fields).toEqual([]);

    const { frontmatter, body } = parseSkillFrontmatter(skill.markdown);
    expect(frontmatter).toEqual({
      name: "debug-root-cause",
      description:
        "Debug par la cause racine — Diagnostique la cause racine sur un bug reproductible.",
    });
    expect(body).toContain(GRIMOIRE_SKILL_MARKER);
    expect(body.replace(GRIMOIRE_SKILL_MARKER, "").trim()).toBe(
      "Identifie la cause racine avant de corriger.",
    );
    expect(result.convertedFieldsCount).toBe(0);
  });

  it("converts {{Fields}} into an expected inputs section and removes raw {{x}} tokens outside code blocks", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "cartographier-impact.md": `---
title: "Cartographier l'impact"
category: "cadrage"
usageNote: "Cartographie les appelants avant de modifier une cible."
tags:
  - "skill"
---
Avant de changer {{cible}}, vérifie {{scope}} et re-vérifie {{cible}}.
Conserve \`{{inline_code}}\` intact.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const result = exportSkills(catalog);

    expect(result.skills).toHaveLength(1);
    const skill = result.skills[0]!;
    expect(skill.fields).toEqual(["cible", "scope"]);
    expect(result.convertedFieldsCount).toBe(3);

    const { body } = parseSkillFrontmatter(skill.markdown);
    expect(findFieldOccurrences(body)).toHaveLength(0);
    expect(body).toContain("## Entrées attendues");
    expect(body).toContain("- `cible`");
    expect(body).toContain("- `scope`");
    expect(body).toContain("`{{inline_code}}`");
    expect(body).toContain(
      "Avant de changer `<cible>`, vérifie `<scope>` et re-vérifie `<cible>`.",
    );
  });

  it("rejects skill Prompts whose id is not valid kebab-case", () => {
    const invalidCatalog: Catalog = {
      config: VALID_CONFIG,
      prompts: [
        {
          id: "Invalid_ID",
          title: "Invalide",
          category: "cadrage",
          usageNote: "Test id invalide.",
          tags: ["skill"],
          contextTags: ["test"],
          content: "Contenu.",
        },
      ],
    };

    expect(() => exportSkills(invalidCatalog)).toThrow(/kebab-case/i);
  });

  it("exports all skill-tagged Prompts from the real embedded catalog with valid SKILL.md output", async () => {
    const embeddedDir = path.resolve(process.cwd(), "assets/prompts");
    const catalog = await loadCatalog(new FilesystemCatalogSource(embeddedDir));
    const result = exportSkills(catalog);

    expect(result.skills).toHaveLength(37);

    for (const skill of result.skills) {
      expect(skill.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(skill.relativePath).toBe(`${skill.id}/SKILL.md`);
      const { frontmatter, body } = parseSkillFrontmatter(skill.markdown);
      expect(frontmatter.name).toBe(skill.id);
      expect(typeof frontmatter.description).toBe("string");
      expect((frontmatter.description as string).length).toBeGreaterThan(10);
      expect(findFieldOccurrences(body)).toHaveLength(0);
    }
  });

  it("parses --out, --out=, positional path, and ~ expansion for target directory", () => {
    const cwd = "/repo";
    const home = "/Users/dev";
    expect(parseExportSkillsOutputDir([], cwd, home)).toBe("/repo/dist/skills");
    expect(parseExportSkillsOutputDir([".agents/skills"], cwd, home)).toBe(
      "/repo/.agents/skills",
    );
    expect(
      parseExportSkillsOutputDir(["--out", "~/.claude/skills"], cwd, home),
    ).toBe("/Users/dev/.claude/skills");
    expect(
      parseExportSkillsOutputDir(["--out=~/.agents/skills"], cwd, home),
    ).toBe("/Users/dev/.agents/skills");
  });

  it("writes Grimoire skills without overwriting existing non-Grimoire skills, while updating Grimoire-managed ones", async () => {
    const outDir = await mkdtemp(path.join(os.tmpdir(), "grimoire-out-"));
    try {
      const foreignPath = path.join(outDir, "debug-root-cause/SKILL.md");
      await mkdir(path.dirname(foreignPath), { recursive: true });
      await writeFile(
        foreignPath,
        "# Custom user skill\nDo not touch.\n",
        "utf8",
      );

      const managedPath = path.join(outDir, "plan-phase/SKILL.md");
      await mkdir(path.dirname(managedPath), { recursive: true });
      await writeFile(
        managedPath,
        `---\nname: plan-phase\ndescription: old\n---\n${GRIMOIRE_SKILL_MARKER}\n\nOld body.\n`,
        "utf8",
      );

      const catalog: Catalog = {
        config: VALID_CONFIG,
        prompts: [
          {
            id: "debug-root-cause",
            title: "Debug",
            category: "debug",
            usageNote: "Debug root cause.",
            tags: ["skill"],
            contextTags: ["debug"],
            content: "New debug content.",
          },
          {
            id: "plan-phase",
            title: "Plan",
            category: "cadrage",
            usageNote: "Plan par phases.",
            tags: ["skill"],
            contextTags: ["plan"],
            content: "Updated plan content.",
          },
        ],
      };

      const { skills } = exportSkills(catalog);
      const writeResult = await writeExportedSkills(skills, outDir);

      expect(writeResult.skipped).toEqual(["debug-root-cause"]);
      expect(writeResult.written).toEqual(["plan-phase"]);

      expect(await readFile(foreignPath, "utf8")).toBe(
        "# Custom user skill\nDo not touch.\n",
      );
      expect(await readFile(managedPath, "utf8")).toContain(
        "Updated plan content.",
      );
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });
});
