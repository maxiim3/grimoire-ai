import os from "node:os";
import { loadSkillInventory } from "../src/application/load-skill-inventory";
import {
  buildSkillSnapshot,
  formatSkillInventoryReport,
  writeSkillSnapshot,
} from "../src/application/skill-snapshot";
import { FilesystemSkillSource } from "../src/infrastructure/filesystem-skill-source";

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const inventory = await loadSkillInventory(
    new FilesystemSkillSource({ homeDir: os.homedir() }),
  );
  console.log(formatSkillInventoryReport(inventory));

  if (dryRun) return;
  const filePath = await writeSkillSnapshot(
    buildSkillSnapshot(inventory, new Date()),
    process.cwd(),
  );
  console.log(`Instantané local écrit (ignoré par git) : ${filePath}`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
