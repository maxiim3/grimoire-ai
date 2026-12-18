import { parse as parseYaml } from "yaml";
import { SkillInventory } from "../../core/skills";
import {
  buildSkillInventory,
  ParsedSkillCopy,
} from "../domain/skill-inventory";
import { RawSkillFile, SkillSource } from "./skill-source";

interface SkillFrontmatter {
  readonly name?: string;
  readonly description?: string;
  readonly whenToUse?: string;
  readonly disableModelInvocation?: boolean;
}

function asText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lowered = value.trim().toLowerCase();
    if (lowered === "true") return true;
    if (lowered === "false") return false;
  }
  return undefined;
}

/** Lit le frontmatter YAML d'un SKILL.md ; tolérant, ne jette jamais. */
export function parseSkillFrontmatter(rawContent: string): {
  readonly frontmatter: SkillFrontmatter;
  readonly error?: string;
} {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
  if (!match) {
    return { frontmatter: {}, error: "frontmatter absent" };
  }

  let data: unknown;
  try {
    data = parseYaml(match[1] ?? "");
  } catch (error) {
    return {
      frontmatter: {},
      error: `frontmatter invalide (${error instanceof Error ? error.message : String(error)})`,
    };
  }
  if (!data || typeof data !== "object") {
    return { frontmatter: {} };
  }

  const record = data as Record<string, unknown>;
  return {
    frontmatter: {
      name: asText(record.name),
      description: asText(record.description),
      whenToUse: asText(record.when_to_use ?? record["when-to-use"]),
      disableModelInvocation: asBoolean(record["disable-model-invocation"]),
    },
  };
}

function toParsedCopy(file: RawSkillFile, warnings: string[]): ParsedSkillCopy {
  const { frontmatter, error } = parseSkillFrontmatter(file.rawContent);
  if (error) {
    warnings.push(`${file.path} : ${error}`);
  }
  return {
    origin: file.origin,
    agent: file.agent,
    path: file.path,
    dirName: file.dirName,
    pluginName: file.pluginName,
    rawContent: file.rawContent,
    ...frontmatter,
  };
}

/** Lit toutes les sources de skills puis construit l'inventaire dédupliqué. */
export async function loadSkillInventory(
  source: SkillSource,
): Promise<SkillInventory> {
  const { files, overrides, warnings } = await source.read();
  const allWarnings = [...warnings];
  const copies = files.map((file) => toParsedCopy(file, allWarnings));
  return buildSkillInventory(copies, overrides, allWarnings);
}
