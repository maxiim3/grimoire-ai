import {
  SKILL_DESCRIPTION_MODEL_LIMIT,
  SkillAgentId,
  SkillCopy,
  SkillEntry,
  SkillInventory,
  SkillInventoryStats,
  SkillInvocationMode,
  SkillOrigin,
  SkillTriggerSource,
} from "../../core/skills";

/** Copie de skill lue sur le disque, frontmatter déjà parsé. */
export interface ParsedSkillCopy {
  readonly origin: SkillOrigin;
  readonly agent: SkillAgentId;
  readonly path: string;
  /** Nom du dossier qui contient SKILL.md (repli si `name` est absent). */
  readonly dirName: string;
  /** Nom du plugin Claude, pour l'invocation `plugin:skill`. */
  readonly pluginName?: string;
  readonly rawContent: string;
  readonly name?: string;
  readonly description?: string;
  readonly whenToUse?: string;
  readonly disableModelInvocation?: boolean;
}

/** Valeurs `skillOverrides` de Claude Code, indexées par nom de skill. */
export type SkillOverrides = Readonly<Record<string, string>>;

const ORIGIN_PRIORITY: readonly SkillOrigin[] = [
  "claude-user",
  "claude-plugin",
  "claude-synced",
  "antigravity",
];
const AGENT_ORDER: readonly SkillAgentId[] = ["claude-code", "antigravity"];

const TRIGGER_CLAUSE_PATTERN =
  /\b(?:use (?:this skill |this |it )?(?:when(?:ever)?|for|to|if|on|after|before)\b|trigger(?:s|ed)?\b|read this skill\b|invoke (?:when|for)\b|when the user\b)|(?:^|\s)(?:à|a) (?:utiliser|charger|déclencher)\b|(?:^|\s)utiliser (?:quand|lorsque|dès|pour)\b|(?:^|\s)quand l['’]utilisateur\b/i;
const QUOTED_KEYWORD_PATTERN =
  /(?<![\p{L}\d])'([^'\n]{2,60})'(?![\p{L}\d])|"([^"\n]{2,60})"|«\s*([^»\n]{2,60}?)\s*»|“([^”\n]{2,60})”|`([^`\n]{2,60})`/gu;

function normalizeContent(raw: string): string {
  return raw.replace(/\r\n/g, "\n").trim();
}

/** FNV-1a 32 bits, suffisant pour comparer deux copies d'un même skill. */
export function hashSkillContent(raw: string): string {
  const content = normalizeContent(raw);
  let hash = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function splitSentences(text: string): string[] {
  return collapseWhitespace(text)
    .split(/(?<=[.!?;])\s+(?=[A-ZÀ-Ý«"'“])/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

function stripTrailingPunctuation(text: string): string {
  return text.replace(/[\s.;:,]+$/u, "");
}

function extractQuotedKeywords(text: string): string[] {
  const keywords: string[] = [];
  for (const match of text.matchAll(QUOTED_KEYWORD_PATTERN)) {
    const keyword = (
      match[1] ??
      match[2] ??
      match[3] ??
      match[4] ??
      match[5] ??
      ""
    ).trim();
    if (keyword.length >= 2) {
      keywords.push(keyword);
    }
  }
  return keywords;
}

function uniqueCaseInsensitive(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(value);
    }
  }
  return result;
}

/**
 * Dérive les déclencheurs d'un skill. Aucun champ dédié n'existe :
 * `when_to_use` prime ; sinon on garde les phrases de la description qui disent
 * quand l'utiliser (Use when, Trigger, À utiliser…) et les mots-clés cités entre guillemets.
 */
export function deriveSkillTriggers(
  description: string | undefined,
  whenToUse: string | undefined,
): {
  readonly triggers: readonly string[];
  readonly source: SkillTriggerSource;
} {
  if (whenToUse && whenToUse.trim().length > 0) {
    const sentences = splitSentences(whenToUse).map(stripTrailingPunctuation);
    return {
      triggers: uniqueCaseInsensitive([
        ...sentences,
        ...extractQuotedKeywords(whenToUse),
      ]),
      source: "when_to_use",
    };
  }

  if (!description) {
    return { triggers: [], source: "none" };
  }

  const clauses: string[] = [];
  for (const sentence of splitSentences(description)) {
    const match = TRIGGER_CLAUSE_PATTERN.exec(sentence);
    if (match) {
      clauses.push(
        stripTrailingPunctuation(sentence.slice(match.index).trimStart()),
      );
    }
  }
  const keywords = extractQuotedKeywords(description);

  if (clauses.length === 0) {
    // Rien ou seulement des mots-clés isolés : la première phrase sert de repli.
    const firstSentence = buildFirstSentenceFallback(description);
    if (!firstSentence) {
      return { triggers: [], source: "none" };
    }
    return {
      triggers: uniqueCaseInsensitive([firstSentence, ...keywords]),
      source: "first-sentence",
    };
  }

  return {
    triggers: uniqueCaseInsensitive([...clauses, ...keywords]),
    source: "description",
  };
}

const FIRST_SENTENCE_MAX_LENGTH = 160;

function buildFirstSentenceFallback(description: string): string | null {
  const first = splitSentences(description)[0];
  if (!first) return null;
  const sentence = stripTrailingPunctuation(first);
  if (sentence.length === 0) return null;
  const characters = Array.from(sentence);
  return characters.length > FIRST_SENTENCE_MAX_LENGTH
    ? `${characters
        .slice(0, FIRST_SENTENCE_MAX_LENGTH - 1)
        .join("")
        .trimEnd()}…`
    : sentence;
}

/**
 * Description réellement chargée dans le contexte du modèle :
 * `description` puis `when_to_use`, coupée à 1536 caractères.
 */
export function buildModelDescription(
  description: string | undefined,
  whenToUse: string | undefined,
): {
  readonly text: string;
  readonly truncated: boolean;
  readonly length: number;
} {
  const full = [description, whenToUse]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part.length > 0)
    .join("\n");
  const characters = Array.from(full);
  const truncated = characters.length > SKILL_DESCRIPTION_MODEL_LIMIT;
  return {
    text: truncated
      ? characters.slice(0, SKILL_DESCRIPTION_MODEL_LIMIT).join("")
      : full,
    truncated,
    length: characters.length,
  };
}

function isOverrideOff(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "off";
}

function resolveOverride(
  copy: ParsedSkillCopy,
  name: string,
  overrides: SkillOverrides,
): string | undefined {
  const qualified = copy.pluginName ? `${copy.pluginName}:${name}` : undefined;
  return (qualified ? overrides[qualified] : undefined) ?? overrides[name];
}

function skillName(copy: ParsedSkillCopy): string {
  const name = copy.name?.trim();
  return name && name.length > 0 ? name : copy.dirName;
}

function sortByOriginPriority(
  copies: readonly ParsedSkillCopy[],
): ParsedSkillCopy[] {
  return [...copies].sort(
    (a, b) =>
      ORIGIN_PRIORITY.indexOf(a.origin) - ORIGIN_PRIORITY.indexOf(b.origin) ||
      AGENT_ORDER.indexOf(a.agent) - AGENT_ORDER.indexOf(b.agent) ||
      a.path.localeCompare(b.path, "en"),
  );
}

function buildEntry(
  name: string,
  copies: readonly ParsedSkillCopy[],
  overrides: SkillOverrides,
): SkillEntry {
  const sorted = sortByOriginPriority(copies);
  const primary = sorted[0]!;

  const skillCopies: SkillCopy[] = sorted.map((copy) => ({
    origin: copy.origin,
    agent: copy.agent,
    path: copy.path,
    invocationName: copy.pluginName ? `${copy.pluginName}:${name}` : name,
    contentHash: hashSkillContent(copy.rawContent),
  }));

  const agents = AGENT_ORDER.filter((agent) =>
    sorted.some((copy) => copy.agent === agent),
  );
  const origins = ORIGIN_PRIORITY.filter((origin) =>
    sorted.some((copy) => copy.origin === origin),
  );
  const divergent =
    new Set(skillCopies.map((copy) => copy.contentHash)).size > 1;

  // skillOverrides est un réglage Claude Code : il ne coupe que cet agent.
  const disabledFor: SkillAgentId[] = agents.filter(
    (agent) =>
      agent === "claude-code" &&
      sorted.some(
        (copy) =>
          copy.agent === "claude-code" &&
          isOverrideOff(resolveOverride(copy, name, overrides)),
      ),
  );

  let mode: SkillInvocationMode;
  if (disabledFor.length === agents.length) {
    mode = "disabled";
  } else if (primary.disableModelInvocation === true) {
    mode = "manual";
  } else {
    mode = "automatic";
  }

  const description = primary.description?.trim() ?? "";
  const { triggers, source } = deriveSkillTriggers(
    primary.description,
    primary.whenToUse,
  );
  const model = buildModelDescription(primary.description, primary.whenToUse);

  return {
    name,
    description,
    modelDescription: model.text,
    modelDescriptionTruncated: model.truncated,
    modelDescriptionLength: model.length,
    triggers,
    triggerSource: source,
    mode,
    agents,
    disabledFor,
    origins,
    divergent,
    copies: skillCopies,
    path: primary.path,
    markdown: primary.rawContent,
  };
}

/** Clé de comptage par source : `origine/agent`. */
export function sourceKey(origin: SkillOrigin, agent: SkillAgentId): string {
  return `${origin}/${agent}`;
}

export function computeSkillInventoryStats(
  skills: readonly SkillEntry[],
): SkillInventoryStats {
  const copiesBySource: Record<string, number> = {};
  for (const skill of skills) {
    for (const copy of skill.copies) {
      const key = sourceKey(copy.origin, copy.agent);
      copiesBySource[key] = (copiesBySource[key] ?? 0) + 1;
    }
  }

  return {
    copiesBySource,
    uniqueCount: skills.length,
    sharedByAllAgents: skills.filter(
      (skill) => skill.agents.length === AGENT_ORDER.length,
    ).length,
    divergentCount: skills.filter((skill) => skill.divergent).length,
    withoutTriggers: skills.filter(
      (skill) =>
        skill.triggerSource === "none" ||
        skill.triggerSource === "first-sentence",
    ).length,
    disabledCount: skills.filter((skill) => skill.mode === "disabled").length,
    manualCount: skills.filter((skill) => skill.mode === "manual").length,
  };
}

/**
 * Regroupe les copies par nom de skill : une seule entrée par nom, avec la liste
 * des agents qui la voient. Deux copies au contenu différent donnent une entrée
 * marquée divergente ; la copie de référence suit la priorité
 * user Claude > plugin > synchronisé > Antigravity.
 */
export function buildSkillInventory(
  copies: readonly ParsedSkillCopy[],
  overrides: SkillOverrides = {},
  warnings: readonly string[] = [],
): SkillInventory {
  const groups = new Map<string, ParsedSkillCopy[]>();
  const seenPaths = new Set<string>();

  for (const copy of copies) {
    const pathKey = `${copy.agent}::${copy.path}`;
    if (seenPaths.has(pathKey)) {
      continue;
    }
    seenPaths.add(pathKey);

    const name = skillName(copy);
    const group = groups.get(name);
    if (group) {
      group.push(copy);
    } else {
      groups.set(name, [copy]);
    }
  }

  const skills = [...groups.entries()]
    .map(([name, group]) => buildEntry(name, group, overrides))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  return {
    skills,
    stats: computeSkillInventoryStats(skills),
    warnings,
  };
}
