import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { stringify as stringifyYaml } from "yaml";
import { Catalog, Prompt } from "../domain/catalog";
import { replaceFieldOccurrences } from "../domain/fields";

export const SKILL_TAG_ID = "skill";
export const GRIMOIRE_SKILL_MARKER = "<!-- generated-by: grimoire-ai -->";

const KEBAB_CASE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface ExportedSkill {
  readonly id: string;
  readonly relativePath: string;
  readonly name: string;
  readonly description: string;
  readonly markdown: string;
  readonly fields: readonly string[];
}

export interface SkillsExportResult {
  readonly skills: readonly ExportedSkill[];
  readonly convertedFieldsCount: number;
}

function buildSkillDescription(prompt: Prompt): string {
  return `${prompt.title} — ${prompt.usageNote}`;
}

function buildSkillBody(content: string): {
  readonly body: string;
  readonly fields: readonly string[];
  readonly convertedFieldsCount: number;
} {
  const uniqueFields: string[] = [];
  const seenFields = new Set<string>();

  const { content: replacedContent, replacedCount } = replaceFieldOccurrences(
    content,
    (occurrence) => {
      if (!seenFields.has(occurrence.name)) {
        seenFields.add(occurrence.name);
        uniqueFields.push(occurrence.name);
      }
      return `\`<${occurrence.name}>\``;
    },
  );

  if (uniqueFields.length === 0) {
    return {
      body: replacedContent.trim(),
      fields: [],
      convertedFieldsCount: 0,
    };
  }

  const inputsSection = [
    "## Entrées attendues",
    "",
    "Déduis chaque entrée du contexte si elle est évidente ; sinon, demande-la à l'utilisateur avant d'exécuter la procédure.",
    "",
    ...uniqueFields.map((field) => `- \`${field}\``),
  ].join("\n");

  return {
    body: `${inputsSection}\n\n${replacedContent.trim()}`,
    fields: uniqueFields,
    convertedFieldsCount: replacedCount,
  };
}

function formatSkillMarkdown(
  name: string,
  description: string,
  body: string,
): string {
  const frontmatter = stringifyYaml({ name, description }).trimEnd();
  return `---\n${frontmatter}\n---\n${GRIMOIRE_SKILL_MARKER}\n\n${body}\n`;
}

export function parseExportSkillsOutputDir(
  argv: readonly string[],
  cwd: string,
  homeDir: string,
): string {
  let rawTarget = "dist/skills";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg) continue;
    if (arg === "--out" && argv[i + 1]) {
      rawTarget = argv[i + 1]!;
      break;
    }
    if (arg.startsWith("--out=")) {
      rawTarget = arg.slice("--out=".length);
      break;
    }
    if (!arg.startsWith("-")) {
      rawTarget = arg;
      break;
    }
  }

  const expanded =
    rawTarget === "~"
      ? homeDir
      : rawTarget.startsWith("~/")
        ? path.join(homeDir, rawTarget.slice(2))
        : rawTarget;

  return path.resolve(cwd, expanded);
}

export interface WriteSkillsResult {
  readonly written: readonly string[];
  readonly skipped: readonly string[];
}

export async function writeExportedSkills(
  skills: readonly ExportedSkill[],
  outputDir: string,
): Promise<WriteSkillsResult> {
  const written: string[] = [];
  const skipped: string[] = [];

  for (const skill of skills) {
    const filePath = path.join(outputDir, skill.relativePath);
    let existing: string | null = null;
    try {
      existing = await readFile(filePath, "utf8");
    } catch {
      existing = null;
    }

    if (existing !== null && !existing.includes(GRIMOIRE_SKILL_MARKER)) {
      skipped.push(skill.id);
      continue;
    }

    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, skill.markdown, "utf8");
    written.push(skill.id);
  }

  return { written, skipped };
}

export function exportSkills(catalog: Catalog): SkillsExportResult {
  const skillPrompts = catalog.prompts
    .filter((prompt) => prompt.tags.includes(SKILL_TAG_ID))
    .sort((a, b) => a.id.localeCompare(b.id, "en"));

  let totalConvertedFields = 0;
  const skills: ExportedSkill[] = skillPrompts.map((prompt) => {
    if (!KEBAB_CASE_PATTERN.test(prompt.id)) {
      throw new Error(
        `Le Prompt "${prompt.id}" ne peut pas être exporté en skill : son identifiant doit être en kebab-case valide.`,
      );
    }

    const description = buildSkillDescription(prompt);
    const { body, fields, convertedFieldsCount } = buildSkillBody(
      prompt.content,
    );
    totalConvertedFields += convertedFieldsCount;

    return {
      id: prompt.id,
      relativePath: `${prompt.id}/SKILL.md`,
      name: prompt.id,
      description,
      markdown: formatSkillMarkdown(prompt.id, description, body),
      fields,
    };
  });

  return {
    skills,
    convertedFieldsCount: totalConvertedFields,
  };
}
