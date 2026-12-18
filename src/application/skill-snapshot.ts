import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  SKILL_AGENT_LABELS,
  SKILL_ORIGIN_LABELS,
  SKILL_SNAPSHOT_FILENAME,
  SkillAgentId,
  SkillInventory,
  SkillOrigin,
  SkillSnapshot,
} from "../../core/skills";

/** Dossier local, ignoré par git et exclu du build publié. */
export const SKILL_SNAPSHOT_RELATIVE_DIR = path.join("web", ".local");

export function buildSkillSnapshot(
  inventory: SkillInventory,
  now: Date,
): SkillSnapshot {
  return { version: 1, generatedAt: now.toISOString(), ...inventory };
}

export async function writeSkillSnapshot(
  snapshot: SkillSnapshot,
  repoRoot: string,
): Promise<string> {
  const dir = path.join(repoRoot, SKILL_SNAPSHOT_RELATIVE_DIR);
  await mkdir(dir, { recursive: true });
  const filePath = path.join(dir, SKILL_SNAPSHOT_FILENAME);
  await writeFile(filePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  return filePath;
}

/** Résumé texte de l'inventaire pour la ligne de commande. */
export function formatSkillInventoryReport(inventory: SkillInventory): string {
  const { stats } = inventory;
  const lines = ["Copies par source :"];
  const originOrder = Object.keys(SKILL_ORIGIN_LABELS);
  const entries = Object.entries(stats.copiesBySource).sort(
    ([a], [b]) =>
      originOrder.indexOf(a.split("/")[0] ?? "") -
        originOrder.indexOf(b.split("/")[0] ?? "") || a.localeCompare(b, "en"),
  );
  for (const [key, count] of entries) {
    const [origin, agent] = key.split("/") as [SkillOrigin, SkillAgentId];
    lines.push(
      `  ${SKILL_ORIGIN_LABELS[origin] ?? origin} → ${SKILL_AGENT_LABELS[agent] ?? agent} : ${count}`,
    );
  }
  lines.push(
    `Skills uniques : ${stats.uniqueCount}`,
    `Partagés par les deux agents : ${stats.sharedByAllAgents}`,
    `Divergents : ${stats.divergentCount}`,
    `Sans déclencheur dérivable (repli 1re phrase ou rien) : ${stats.withoutTriggers}`,
    `Désactivés : ${stats.disabledCount} · Manuels : ${stats.manualCount}`,
  );
  if (inventory.warnings.length > 0) {
    lines.push(
      "Avertissements :",
      ...inventory.warnings.map((w) => `  - ${w}`),
    );
  }
  return lines.join("\n");
}
