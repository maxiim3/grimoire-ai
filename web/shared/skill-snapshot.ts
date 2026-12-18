import { existsSync } from "node:fs";
import { join } from "node:path";
import { normalizeBaseUrl } from "./base-url";

export const SKILL_SNAPSHOT_FILE = "skills-snapshot.json";

/**
 * L'instantané des skills contient les skills personnels de l'utilisateur :
 * il n'est servi que par une build locale (base `/`, hors CI) et seulement s'il existe.
 * Le build GitHub Pages (base `/grimoire-ai/`, CI) ne l'embarque jamais.
 */
export function shouldServeSkillSnapshot(options: {
  readonly snapshotDir: string;
  readonly baseURL: string | undefined;
  readonly env: Readonly<Record<string, string | undefined>>;
}): boolean {
  if (options.env.CI || options.env.GITHUB_ACTIONS) return false;
  if (normalizeBaseUrl(options.baseURL) !== "/") return false;
  return existsSync(join(options.snapshotDir, SKILL_SNAPSHOT_FILE));
}
