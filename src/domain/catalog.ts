export type CategoryId = string;
export type TagId = string;

export interface Category {
  readonly id: CategoryId;
  readonly label: string;
  readonly order: number;
}

export interface Tag {
  readonly id: TagId;
  readonly label: string;
}

export interface CatalogConfig {
  readonly categories: readonly Category[];
  readonly tags: readonly Tag[];
}

export interface Prompt {
  readonly id: string;
  readonly title: string;
  readonly category: CategoryId;
  readonly usageNote: string;
  readonly tags: readonly TagId[];
  readonly contextTags: readonly string[];
  readonly content: string;
}

export interface Catalog {
  readonly config: CatalogConfig;
  readonly prompts: readonly Prompt[];
}

export interface RawPromptInput {
  readonly id: string;
  readonly filename: string;
  readonly frontmatter: unknown;
  readonly content: string;
}

export class CatalogValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Catalogue invalide :\n- ${issues.join("\n- ")}`);
    this.name = "CatalogValidationError";
    this.issues = issues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateCatalogConfig(raw: unknown): CatalogConfig {
  const issues: string[] = [];

  if (!isRecord(raw)) {
    throw new CatalogValidationError([
      "config.json doit contenir un objet JSON valide.",
    ]);
  }

  const rawCategories = raw.categories;
  const rawTags = raw.tags;

  const categories: Category[] = [];
  const seenCategoryIds = new Set<string>();

  if (!Array.isArray(rawCategories) || rawCategories.length === 0) {
    issues.push("config.json : 'categories' doit être une liste non vide.");
  } else {
    for (const [index, entry] of rawCategories.entries()) {
      if (!isRecord(entry)) {
        issues.push(`config.json : categories[${index}] doit être un objet.`);
        continue;
      }
      const id = asNonEmptyString(entry.id);
      const label = asNonEmptyString(entry.label);
      const order =
        typeof entry.order === "number" && Number.isFinite(entry.order)
          ? entry.order
          : null;

      if (!id || !label || order === null) {
        issues.push(
          `config.json : categories[${index}] doit définir 'id', 'label' et 'order'.`,
        );
        continue;
      }
      if (seenCategoryIds.has(id)) {
        issues.push(`config.json : Category dupliquée '${id}'.`);
        continue;
      }
      seenCategoryIds.add(id);
      categories.push({ id, label, order });
    }
  }

  const tags: Tag[] = [];
  const seenTagIds = new Set<string>();

  if (!Array.isArray(rawTags) || rawTags.length === 0) {
    issues.push("config.json : 'tags' doit être une liste non vide.");
  } else {
    for (const [index, entry] of rawTags.entries()) {
      if (!isRecord(entry)) {
        issues.push(`config.json : tags[${index}] doit être un objet.`);
        continue;
      }
      const id = asNonEmptyString(entry.id);
      const label = asNonEmptyString(entry.label);

      if (!id || !label) {
        issues.push(
          `config.json : tags[${index}] doit définir 'id' et 'label'.`,
        );
        continue;
      }
      if (seenTagIds.has(id)) {
        issues.push(`config.json : Tag dupliqué '${id}'.`);
        continue;
      }
      seenTagIds.add(id);
      tags.push({ id, label });
    }
  }

  if (issues.length > 0) {
    throw new CatalogValidationError(issues);
  }

  categories.sort((a, b) => a.order - b.order);

  return { categories, tags };
}

export function validateCatalog(
  config: CatalogConfig,
  rawPrompts: readonly RawPromptInput[],
): Catalog {
  const issues: string[] = [];
  const allowedCategories = new Set(config.categories.map((c) => c.id));
  const allowedTags = new Set(config.tags.map((t) => t.id));
  const prompts: Prompt[] = [];

  for (const rawPrompt of rawPrompts) {
    const { id, filename, frontmatter, content } = rawPrompt;

    if (!isRecord(frontmatter)) {
      issues.push(`${filename} : frontmatter YAML invalide ou absent.`);
      continue;
    }

    const title = asNonEmptyString(frontmatter.title);
    const category = asNonEmptyString(frontmatter.category);
    const usageNote = asNonEmptyString(frontmatter.usageNote);
    const trimmedContent = content.trim();

    if (!title) {
      issues.push(`${filename} : 'title' requis et non vide.`);
    }
    if (!category) {
      issues.push(`${filename} : 'category' requise et non vide.`);
    } else if (!allowedCategories.has(category)) {
      issues.push(
        `${filename} : Category inconnue '${category}' (absente de config.json).`,
      );
    }
    if (!usageNote) {
      issues.push(`${filename} : 'usageNote' requise et non vide.`);
    }
    if (trimmedContent.length === 0) {
      issues.push(`${filename} : le contenu du Prompt ne peut pas être vide.`);
    }

    const parsedTags: TagId[] = [];
    if (frontmatter.tags !== undefined) {
      if (!Array.isArray(frontmatter.tags)) {
        issues.push(`${filename} : 'tags' doit être une liste.`);
      } else {
        const seenPromptTags = new Set<string>();
        for (const rawTag of frontmatter.tags) {
          const tag = asNonEmptyString(rawTag);
          if (!tag || !allowedTags.has(tag)) {
            issues.push(
              `${filename} : Tag inconnu '${String(rawTag)}' (hors ensemble fermé de config.json).`,
            );
            continue;
          }
          if (!seenPromptTags.has(tag)) {
            seenPromptTags.add(tag);
            parsedTags.push(tag);
          }
        }
      }
    }

    const parsedContextTags: string[] = [];
    if (frontmatter.contextTags !== undefined) {
      if (!Array.isArray(frontmatter.contextTags)) {
        issues.push(`${filename} : 'contextTags' doit être une liste.`);
      } else {
        const seenContextTags = new Set<string>();
        for (const rawContextTag of frontmatter.contextTags) {
          const contextTag = asNonEmptyString(rawContextTag);
          if (!contextTag) {
            issues.push(
              `${filename} : 'contextTags' doit contenir uniquement des chaînes non vides.`,
            );
            continue;
          }
          const normalizedKey = contextTag.toLowerCase();
          if (!seenContextTags.has(normalizedKey)) {
            seenContextTags.add(normalizedKey);
            parsedContextTags.push(contextTag);
          }
        }
      }
    }

    if (title && category && usageNote && trimmedContent.length > 0) {
      prompts.push({
        id,
        title,
        category,
        usageNote,
        tags: parsedTags,
        contextTags: parsedContextTags,
        content: trimmedContent,
      });
    }
  }

  if (issues.length > 0) {
    throw new CatalogValidationError(issues);
  }

  return { config, prompts };
}
