import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { SkillAgentId, SkillOrigin } from "../../core/skills";
import {
  RawSkillFile,
  RawSkillSourceData,
  SkillSource,
} from "../application/skill-source";

export interface FilesystemSkillSourceOptions {
  /** Dossier personnel ; remplaçable par un dossier factice en test. */
  readonly homeDir: string;
}

interface InstalledPluginRecord {
  readonly scope?: string;
  readonly installPath?: string;
  readonly projectPath?: string;
}

const SYNCED_DIR_NAME = "synced";

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (
      isErrnoException(error) &&
      (error.code === "ENOENT" || error.code === "ENOTDIR")
    ) {
      return null;
    }
    throw error;
  }
}

async function listVisibleDirs(dir: string): Promise<string[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (error) {
    if (
      isErrnoException(error) &&
      (error.code === "ENOENT" || error.code === "ENOTDIR")
    ) {
      return [];
    }
    throw error;
  }

  const dirs: string[] = [];
  for (const name of entries.sort((a, b) => a.localeCompare(b, "en"))) {
    if (name.startsWith(".")) continue;
    try {
      // stat suit les liens symboliques : un skill lié compte comme un dossier.
      if ((await stat(path.join(dir, name))).isDirectory()) {
        dirs.push(name);
      }
    } catch {
      // lien cassé : ignoré
    }
  }
  return dirs;
}

function expandHome(rawPath: string, homeDir: string): string {
  if (rawPath === "~") return homeDir;
  if (rawPath.startsWith("~/")) return path.join(homeDir, rawPath.slice(2));
  return path.resolve(homeDir, rawPath);
}

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

/**
 * Lit, en lecture seule, les skills visibles par Claude Code et Antigravity :
 * skills user (~/.claude/skills), synchronisés (~/.claude/skills/synced),
 * plugins activés (enabledPlugins + installed_plugins.json, plugins synchronisés),
 * dossiers déclarés dans ~/.gemini/config/skills.json et skills propres Antigravity.
 */
export class FilesystemSkillSource implements SkillSource {
  private readonly homeDir: string;
  private readonly claudeDir: string;
  private readonly geminiConfigDir: string;

  constructor(options: FilesystemSkillSourceOptions) {
    this.homeDir = options.homeDir;
    this.claudeDir = path.join(options.homeDir, ".claude");
    this.geminiConfigDir = path.join(options.homeDir, ".gemini", "config");
  }

  async read(): Promise<RawSkillSourceData> {
    const warnings: string[] = [];
    const settings = await this.readJson(
      path.join(this.claudeDir, "settings.json"),
      warnings,
    );

    const files = [
      ...(await this.readClaudeUserSkills()),
      ...(await this.readSyncedSkills()),
      ...(await this.readPluginSkills(settings, warnings)),
      ...(await this.readAntigravitySkills(warnings)),
    ];

    return {
      files,
      overrides: this.readOverrides(settings),
      warnings,
    };
  }

  private async readJson(
    filePath: string,
    warnings: string[],
  ): Promise<Record<string, unknown> | null> {
    const raw = await readTextIfExists(filePath);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    } catch (error) {
      warnings.push(
        `${filePath} : JSON illisible (${error instanceof Error ? error.message : String(error)})`,
      );
      return null;
    }
  }

  private readOverrides(
    settings: Record<string, unknown> | null,
  ): Record<string, string> {
    const raw = settings?.skillOverrides;
    const overrides: Record<string, string> = {};
    if (raw && typeof raw === "object") {
      for (const [name, value] of Object.entries(raw)) {
        if (typeof value === "string") overrides[name] = value;
      }
    }
    return overrides;
  }

  /** Lit `<root>/<dossier>/SKILL.md` sur un seul niveau. */
  private async scanSkillRoot(
    root: string,
    origin: SkillOrigin,
    agent: SkillAgentId,
    options: {
      readonly pluginName?: string;
      readonly skipDirs?: readonly string[];
    } = {},
  ): Promise<RawSkillFile[]> {
    const files: RawSkillFile[] = [];
    for (const dirName of await listVisibleDirs(root)) {
      if (options.skipDirs?.includes(dirName)) continue;
      const skillPath = path.join(root, dirName, "SKILL.md");
      const rawContent = await readTextIfExists(skillPath);
      if (rawContent === null) continue;
      files.push({
        origin,
        agent,
        path: skillPath,
        dirName,
        pluginName: options.pluginName,
        rawContent,
      });
    }
    return files;
  }

  private readClaudeUserSkills(): Promise<RawSkillFile[]> {
    return this.scanSkillRoot(
      path.join(this.claudeDir, "skills"),
      "claude-user",
      "claude-code",
      { skipDirs: [SYNCED_DIR_NAME] },
    );
  }

  private async readSyncedSkills(): Promise<RawSkillFile[]> {
    const syncedRoot = path.join(this.claudeDir, "skills", SYNCED_DIR_NAME);
    const files: RawSkillFile[] = [];
    for (const bucket of await listVisibleDirs(syncedRoot)) {
      files.push(
        ...(await this.scanSkillRoot(
          path.join(syncedRoot, bucket),
          "claude-synced",
          "claude-code",
        )),
      );
    }
    return files;
  }

  private async readPluginSkills(
    settings: Record<string, unknown> | null,
    warnings: string[],
  ): Promise<RawSkillFile[]> {
    const enabledRaw = settings?.enabledPlugins;
    const enabled: Record<string, boolean> = {};
    if (enabledRaw && typeof enabledRaw === "object") {
      for (const [key, value] of Object.entries(enabledRaw)) {
        if (typeof value === "boolean") enabled[key] = value;
      }
    }

    const files: RawSkillFile[] = [];
    const installed = await this.readJson(
      path.join(this.claudeDir, "plugins", "installed_plugins.json"),
      warnings,
    );
    const installedPlugins =
      installed?.plugins && typeof installed.plugins === "object"
        ? (installed.plugins as Record<string, unknown>)
        : {};

    for (const [key, isEnabled] of Object.entries(enabled)) {
      if (!isEnabled || key.endsWith("@synced") || key.endsWith("@builtin")) {
        continue;
      }
      const records = Array.isArray(installedPlugins[key])
        ? (installedPlugins[key] as InstalledPluginRecord[])
        : [];
      const record =
        records.find((entry) => entry.scope === "user") ??
        records.find((entry) => !entry.projectPath);
      if (!record?.installPath) {
        warnings.push(
          records.length > 0
            ? `Plugin ${key} activé mais installé seulement pour un projet : ignoré.`
            : `Plugin ${key} activé mais absent de installed_plugins.json.`,
        );
        continue;
      }
      const pluginName = key.split("@")[0] ?? key;
      files.push(
        ...(await this.scanSkillRoot(
          path.join(record.installPath, "skills"),
          "claude-plugin",
          "claude-code",
          { pluginName },
        )),
      );
    }

    files.push(...(await this.readSyncedPluginSkills(enabled, warnings)));
    return files;
  }

  /**
   * Plugins synchronisés depuis le compte : actifs sauf si
   * `enabledPlugins["<nom>@synced"]` vaut false.
   */
  private async readSyncedPluginSkills(
    enabled: Readonly<Record<string, boolean>>,
    warnings: string[],
  ): Promise<RawSkillFile[]> {
    const syncedRoot = path.join(this.claudeDir, "plugins", SYNCED_DIR_NAME);
    const files: RawSkillFile[] = [];
    const foundKeys = new Set<string>();

    for (const bucket of await listVisibleDirs(syncedRoot)) {
      for (const pluginDir of await listVisibleDirs(
        path.join(syncedRoot, bucket),
      )) {
        const pluginRoot = path.join(syncedRoot, bucket, pluginDir);
        const manifest = await this.readJson(
          path.join(pluginRoot, ".claude-plugin", "plugin.json"),
          warnings,
        );
        const pluginName =
          typeof manifest?.name === "string" ? manifest.name : pluginDir;
        const key = `${pluginName}@synced`;
        foundKeys.add(key);
        if (enabled[key] === false) continue;
        files.push(
          ...(await this.scanSkillRoot(
            path.join(pluginRoot, "skills"),
            "claude-plugin",
            "claude-code",
            { pluginName },
          )),
        );
      }
    }

    for (const [key, isEnabled] of Object.entries(enabled)) {
      if (isEnabled && key.endsWith("@synced") && !foundKeys.has(key)) {
        warnings.push(`Plugin ${key} activé mais absent du disque.`);
      }
    }
    return files;
  }

  private async readAntigravitySkills(
    warnings: string[],
  ): Promise<RawSkillFile[]> {
    const files: RawSkillFile[] = [];
    const claudeSkillsDir = path.join(this.claudeDir, "skills");
    const config = await this.readJson(
      path.join(this.geminiConfigDir, "skills.json"),
      warnings,
    );
    const entries = Array.isArray(config?.entries) ? config.entries : [];

    for (const entry of entries) {
      const rawPath =
        entry &&
        typeof entry === "object" &&
        typeof (entry as { path?: unknown }).path === "string"
          ? (entry as { path: string }).path
          : null;
      if (!rawPath) continue;
      const root = expandHome(rawPath, this.homeDir);
      const origin: SkillOrigin = isInside(root, claudeSkillsDir)
        ? "claude-user"
        : "antigravity";
      files.push(...(await this.scanSkillRoot(root, origin, "antigravity")));
    }

    files.push(
      ...(await this.scanSkillRoot(
        path.join(this.geminiConfigDir, "skills"),
        "antigravity",
        "antigravity",
      )),
    );
    return files;
  }
}
