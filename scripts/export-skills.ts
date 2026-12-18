import os from "node:os";
import path from "node:path";
import {
  exportSkills,
  parseExportSkillsOutputDir,
  writeExportedSkills,
} from "../src/application/export-skills";
import { loadCatalog } from "../src/application/load-catalog";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";

async function main(): Promise<void> {
  const promptsDir = path.resolve(process.cwd(), "assets/prompts");
  const outputDir = parseExportSkillsOutputDir(
    process.argv.slice(2),
    process.cwd(),
    os.homedir(),
  );

  const catalog = await loadCatalog(new FilesystemCatalogSource(promptsDir));
  const { skills, convertedFieldsCount } = exportSkills(catalog);
  const { written, skipped } = await writeExportedSkills(skills, outputDir);

  console.log(
    `Exported ${written.length} skills (${convertedFieldsCount} Fields converted, ${skipped.length} skipped non-Grimoire) to ${outputDir}`,
  );
  if (skipped.length > 0) {
    console.warn(`Skipped existing non-Grimoire skills: ${skipped.join(", ")}`);
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
