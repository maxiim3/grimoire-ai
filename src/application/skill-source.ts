import { SkillAgentId, SkillOrigin } from "../../core/skills";

/** Un SKILL.md trouvé sur la machine, avant parsing. */
export interface RawSkillFile {
  readonly origin: SkillOrigin;
  readonly agent: SkillAgentId;
  readonly path: string;
  readonly dirName: string;
  readonly pluginName?: string;
  readonly rawContent: string;
}

export interface RawSkillSourceData {
  readonly files: readonly RawSkillFile[];
  /** `skillOverrides` de ~/.claude/settings.json. */
  readonly overrides: Readonly<Record<string, string>>;
  /** Anomalies non bloquantes (plugin activé mais absent, JSON illisible…). */
  readonly warnings: readonly string[];
}

/** Port de lecture des skills d'agents installés en local (lecture seule). */
export interface SkillSource {
  read(): Promise<RawSkillSourceData>;
}
