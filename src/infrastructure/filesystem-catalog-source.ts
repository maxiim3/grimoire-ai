import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
  CatalogSource,
  RawCatalogSourceData,
  RawPromptFile,
} from "../application/catalog-source";

export class FilesystemCatalogSource implements CatalogSource {
  private readonly promptsDir: string;

  constructor(promptsDir: string) {
    this.promptsDir = promptsDir;
  }

  async read(): Promise<RawCatalogSourceData> {
    const configPath = path.join(this.promptsDir, "config.json");
    const rawConfigJson = await readFile(configPath, "utf8");

    const entries = await readdir(this.promptsDir, { withFileTypes: true });
    const markdownFilenames = entries
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".md") &&
          !entry.name.startsWith("_"),
      )
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    const promptFiles: RawPromptFile[] = await Promise.all(
      markdownFilenames.map(async (filename) => {
        const rawContent = await readFile(
          path.join(this.promptsDir, filename),
          "utf8",
        );
        const id = path.basename(filename, ".md");
        return { id, filename, rawContent };
      }),
    );

    return { rawConfigJson, promptFiles };
  }
}
