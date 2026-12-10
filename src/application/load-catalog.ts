import { parse as parseYaml } from "yaml";
import {
  Catalog,
  CatalogValidationError,
  RawPromptInput,
  validateCatalog,
  validateCatalogConfig,
} from "../domain/catalog";
import { CatalogSource } from "./catalog-source";

interface ParsedMarkdown {
  readonly frontmatter: unknown;
  readonly content: string;
}

function parseFrontmatterMarkdown(
  filename: string,
  rawContent: string,
): ParsedMarkdown {
  const normalized = rawContent.replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---(?:\n([\s\S]*))?$/.exec(normalized);

  if (!match) {
    throw new CatalogValidationError([
      `${filename} : frontmatter YAML manquant ou mal délimité (attendu entre --- et ---).`,
    ]);
  }

  const yamlBlock = match[1] ?? "";
  const body = match[2] ?? "";

  let frontmatter: unknown;
  try {
    frontmatter = parseYaml(yamlBlock);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new CatalogValidationError([
      `${filename} : frontmatter YAML invalide (${message}).`,
    ]);
  }

  return { frontmatter, content: body };
}

export async function loadCatalog(source: CatalogSource): Promise<Catalog> {
  const { rawConfigJson, promptFiles } = await source.read();

  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(rawConfigJson);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new CatalogValidationError([
      `config.json : JSON invalide (${message}).`,
    ]);
  }

  const config = validateCatalogConfig(parsedConfig);

  const rawPrompts: RawPromptInput[] = [];
  const parseIssues: string[] = [];

  for (const file of promptFiles) {
    try {
      const { frontmatter, content } = parseFrontmatterMarkdown(
        file.filename,
        file.rawContent,
      );
      rawPrompts.push({
        id: file.id,
        filename: file.filename,
        frontmatter,
        content,
      });
    } catch (error) {
      if (error instanceof CatalogValidationError) {
        parseIssues.push(...error.issues);
      } else {
        throw error;
      }
    }
  }

  if (parseIssues.length > 0) {
    throw new CatalogValidationError(parseIssues);
  }

  return validateCatalog(config, rawPrompts);
}
