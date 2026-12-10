import { writeFile } from "node:fs/promises";
import path from "node:path";
import { exportRaycastSnippets } from "../src/application/export-raycast-snippets";
import { loadCatalog } from "../src/application/load-catalog";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";

async function main(): Promise<void> {
  const promptsDir = path.resolve(process.cwd(), "assets/prompts");
  const outputPath = path.resolve(
    process.cwd(),
    process.argv[2] ?? "grimoire-raycast-snippets.json",
  );

  const catalog = await loadCatalog(new FilesystemCatalogSource(promptsDir));
  const { json, snippets } = exportRaycastSnippets(catalog);
  await writeFile(outputPath, json, "utf8");

  console.log(`Exported ${snippets.length} Raycast snippets to ${outputPath}`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
