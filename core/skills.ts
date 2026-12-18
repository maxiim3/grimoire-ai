import {
  prepareQueryTokens,
  prepareSearchDocument,
  scorePreparedDocument,
} from "./search";

/** Agent capable de charger un skill installé sur la machine. */
export type SkillAgentId = "claude-code" | "antigravity";

/** Provenance d'une copie de skill sur le disque. */
export type SkillOrigin =
  "claude-user" | "claude-synced" | "claude-plugin" | "antigravity";

/**
 * Mode d'invocation vu par l'agent : chargé automatiquement par le modèle,
 * uniquement sur appel explicite (`disable-model-invocation`), ou coupé
 * (`skillOverrides` à `off`).
 */
export type SkillInvocationMode = "automatic" | "manual" | "disabled";

/** Source dont les déclencheurs ont été dérivés. */
/**
 * `first-sentence` : aucune clause « quand l'utiliser » trouvée, la première
 * phrase de la description sert de repli.
 */
export type SkillTriggerSource =
  "when_to_use" | "description" | "first-sentence" | "none";

export const SKILL_DESCRIPTION_MODEL_LIMIT = 1536;

export const SKILL_AGENT_LABELS: Readonly<Record<SkillAgentId, string>> = {
  "claude-code": "Claude Code",
  antigravity: "Antigravity",
};

export const SKILL_ORIGIN_LABELS: Readonly<Record<SkillOrigin, string>> = {
  "claude-user": "Skill user Claude",
  "claude-synced": "Skill synchronisé",
  "claude-plugin": "Plugin Claude",
  antigravity: "Skill propre Antigravity",
};

export const SKILL_MODE_LABELS: Readonly<Record<SkillInvocationMode, string>> =
  {
    automatic: "Automatique",
    manual: "Manuel seulement",
    disabled: "Désactivé",
  };

/** Une copie physique d'un skill, vue par un agent. */
export interface SkillCopy {
  readonly origin: SkillOrigin;
  readonly agent: SkillAgentId;
  readonly path: string;
  /** Nom d'invocation dans l'agent (`plugin:skill` pour un plugin Claude). */
  readonly invocationName: string;
  /** Empreinte du contenu normalisé, pour repérer les divergences. */
  readonly contentHash: string;
}

/** Une entrée unique d'inventaire, après déduplication par nom. */
export interface SkillEntry {
  readonly name: string;
  readonly description: string;
  /** Description telle que le modèle la reçoit, coupée à 1536 caractères. */
  readonly modelDescription: string;
  readonly modelDescriptionTruncated: boolean;
  readonly modelDescriptionLength: number;
  readonly triggers: readonly string[];
  readonly triggerSource: SkillTriggerSource;
  readonly mode: SkillInvocationMode;
  /** Agents qui voient ce skill (au moins une copie). */
  readonly agents: readonly SkillAgentId[];
  /** Agents pour lesquels un override coupe le skill. */
  readonly disabledFor: readonly SkillAgentId[];
  readonly origins: readonly SkillOrigin[];
  /** Vrai quand au moins deux copies du même nom ont un contenu différent. */
  readonly divergent: boolean;
  readonly copies: readonly SkillCopy[];
  /** Chemin et contenu complet de la copie de référence. */
  readonly path: string;
  readonly markdown: string;
}

export interface SkillInventoryStats {
  readonly copiesBySource: Readonly<Record<string, number>>;
  readonly uniqueCount: number;
  readonly sharedByAllAgents: number;
  readonly divergentCount: number;
  readonly withoutTriggers: number;
  readonly disabledCount: number;
  readonly manualCount: number;
}

export interface SkillInventory {
  readonly skills: readonly SkillEntry[];
  readonly stats: SkillInventoryStats;
  readonly warnings: readonly string[];
}

/** Instantané JSON local lu par la webapp (jamais publié). */
export interface SkillSnapshot extends SkillInventory {
  readonly version: 1;
  readonly generatedAt: string;
}

export const SKILL_SNAPSHOT_FILENAME = "skills-snapshot.json";

/**
 * Filtre et classe des skills avec le moteur de recherche partagé
 * (multi-tokens AND, synonymes FR/EN, tolérance d'une faute de frappe).
 * Poids : nom (6), déclencheurs (5), description (4), agents/mode (3).
 * Requête vide : ordre d'entrée conservé.
 */
export function searchSkills<
  T extends Pick<SkillEntry, "name" | "description" | "triggers" | "agents"> & {
    readonly mode: string;
  },
>(skills: readonly T[], rawQuery: string): readonly T[] {
  const tokens = prepareQueryTokens(rawQuery);
  if (tokens.length === 0) {
    return skills;
  }

  const matches: Array<{ skill: T; score: number; index: number }> = [];
  skills.forEach((skill, index) => {
    const doc = prepareSearchDocument({
      title: skill.name.replace(/[-_:]/g, " "),
      contextTags: skill.triggers,
      usageNote: skill.description,
      categoryId: skill.mode,
      tagIds: skill.agents,
      tagLabels: skill.agents.map((agent) => SKILL_AGENT_LABELS[agent]),
    });
    const score = scorePreparedDocument(doc, tokens);
    if (score > 0) {
      matches.push({ skill, score, index });
    }
  });

  matches.sort((a, b) => b.score - a.score || a.index - b.index);
  return matches.map((match) => match.skill);
}
