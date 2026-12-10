import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export interface TempCatalogFactory {
  createTempCatalogDir: (
    config: unknown,
    files: Record<string, string>,
  ) => Promise<string>;
  cleanup: () => Promise<void>;
}

export function createTempCatalogFactory(
  prefix = "grimoire-catalog-",
): TempCatalogFactory {
  const tempDirs: string[] = [];

  async function createTempCatalogDir(
    config: unknown,
    files: Record<string, string>,
  ): Promise<string> {
    const dir = await mkdtemp(path.join(tmpdir(), prefix));
    tempDirs.push(dir);

    if (config !== undefined) {
      const configContent =
        typeof config === "string" ? config : JSON.stringify(config, null, 2);
      await writeFile(path.join(dir, "config.json"), configContent, "utf8");
    }

    for (const [filename, content] of Object.entries(files)) {
      await writeFile(path.join(dir, filename), content, "utf8");
    }

    return dir;
  }

  async function cleanup(): Promise<void> {
    await Promise.all(
      tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
    );
  }

  return { createTempCatalogDir, cleanup };
}
