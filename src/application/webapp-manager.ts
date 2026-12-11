import { readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_WEBAPP_PORT,
  formatTailLogs,
  WEBAPP_PACKAGE_NAME,
  WebappBuildStatus,
  WebappDiagnostics,
  WebappPathStatus,
  WebappServerStatus,
} from "../domain/webapp";

export interface WebappPathStore {
  getPath(): Promise<string | null>;
  setPath(webDir: string): Promise<void>;
}

export interface CommandExecutionResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface WebappCommandRunner {
  run(
    command: "install" | "generate",
    webDir: string,
  ): Promise<CommandExecutionResult>;
}

export type RunningWebappServerStatus = Extract<
  WebappServerStatus,
  { state: "running" }
>;

export interface WebappServerController {
  getStatus(): Promise<WebappServerStatus>;
  start(
    outputDir: string,
    webDir: string,
    preferredPort?: number,
  ): Promise<RunningWebappServerStatus>;
  stop(): Promise<void>;
}

export class WebappCommandError extends Error {
  readonly command: "install" | "generate";
  readonly tailLogs: string;

  constructor(
    command: "install" | "generate",
    message: string,
    tailLogs: string,
  ) {
    super(message);
    this.name = "WebappCommandError";
    this.command = command;
    this.tailLogs = tailLogs;
  }
}

export interface WebappManagerDependencies {
  readonly pathStore: WebappPathStore;
  readonly commandRunner: WebappCommandRunner;
  readonly serverController: WebappServerController;
  readonly defaultPort?: number;
}

function expandHomePath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (trimmed === "~") {
    return os.homedir();
  }
  if (trimmed.startsWith("~/")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

async function isGrimoireWebDir(candidateDir: string): Promise<boolean> {
  try {
    const raw = await readFile(path.join(candidateDir, "package.json"), "utf8");
    const parsed = JSON.parse(raw) as { name?: unknown };
    return parsed.name === WEBAPP_PACKAGE_NAME;
  } catch {
    return false;
  }
}

async function statOrNull(targetPath: string) {
  try {
    return await stat(targetPath);
  } catch {
    return null;
  }
}

export async function resolveWebappPath(
  rawPath: string | null,
): Promise<WebappPathStatus> {
  if (!rawPath || rawPath.trim().length === 0) {
    return { status: "missing" };
  }

  const expanded = path.resolve(expandHomePath(rawPath));
  const dirStat = await statOrNull(expanded);
  if (!dirStat?.isDirectory()) {
    return {
      status: "invalid",
      rawPath,
      reason: `Le dossier n'existe pas : ${expanded}`,
    };
  }

  if (await isGrimoireWebDir(expanded)) {
    return {
      status: "valid",
      rawPath,
      webDir: expanded,
      outputDir: path.join(expanded, ".output", "public"),
    };
  }

  const nestedWebDir = path.join(expanded, "web");
  if (await isGrimoireWebDir(nestedWebDir)) {
    return {
      status: "valid",
      rawPath,
      webDir: nestedWebDir,
      outputDir: path.join(nestedWebDir, ".output", "public"),
    };
  }

  return {
    status: "invalid",
    rawPath,
    reason: `Aucun package "${WEBAPP_PACKAGE_NAME}" trouvé dans ${expanded} ni dans ${nestedWebDir}.`,
  };
}

export class WebappManager {
  private readonly pathStore: WebappPathStore;
  private readonly commandRunner: WebappCommandRunner;
  private readonly serverController: WebappServerController;
  private readonly defaultPort: number;

  constructor(deps: WebappManagerDependencies) {
    this.pathStore = deps.pathStore;
    this.commandRunner = deps.commandRunner;
    this.serverController = deps.serverController;
    this.defaultPort = deps.defaultPort ?? DEFAULT_WEBAPP_PORT;
  }

  async validateAndSavePath(rawPath: string): Promise<string> {
    const resolved = await resolveWebappPath(rawPath);
    if (resolved.status !== "valid") {
      const reason =
        resolved.status === "invalid"
          ? resolved.reason
          : "Le chemin du dépôt est requis.";
      throw new Error(reason);
    }

    await this.pathStore.setPath(resolved.webDir);
    return resolved.webDir;
  }

  async inspect(): Promise<WebappDiagnostics> {
    const savedPath = await this.pathStore.getPath();
    const pathStatus = await resolveWebappPath(savedPath);
    const server = await this.serverController.getStatus();

    if (pathStatus.status !== "valid") {
      return {
        path: pathStatus,
        dependenciesInstalled: false,
        build: { ready: false },
        server,
      };
    }

    const nodeModulesStat = await statOrNull(
      path.join(pathStatus.webDir, "node_modules"),
    );
    const dependenciesInstalled = Boolean(nodeModulesStat?.isDirectory());

    const indexHtmlStat = await statOrNull(
      path.join(pathStatus.outputDir, "index.html"),
    );
    const build: WebappBuildStatus = indexHtmlStat?.isFile()
      ? { ready: true, builtAt: indexHtmlStat.mtime.toISOString() }
      : { ready: false };

    return {
      path: pathStatus,
      dependenciesInstalled,
      build,
      server,
    };
  }

  async installDependencies(): Promise<void> {
    const validPath = await this.requireValidPath();
    await this.executeCommand("install", validPath.webDir);
  }

  async buildStatic(): Promise<void> {
    const validPath = await this.requireValidPath();
    const nodeModulesStat = await statOrNull(
      path.join(validPath.webDir, "node_modules"),
    );
    if (!nodeModulesStat?.isDirectory()) {
      throw new Error(
        "Les dépendances de web/ ne sont pas installées. Lancez d'abord pnpm install.",
      );
    }

    await this.executeCommand("generate", validPath.webDir);

    const indexHtmlStat = await statOrNull(
      path.join(validPath.outputDir, "index.html"),
    );
    if (!indexHtmlStat?.isFile()) {
      throw new Error(
        `Le build statique n'a pas produit ${path.join(validPath.outputDir, "index.html")}.`,
      );
    }
  }

  async installAndBuild(): Promise<void> {
    await this.installDependencies();
    await this.buildStatic();
  }

  async start(): Promise<RunningWebappServerStatus> {
    const diagnostics = await this.inspect();
    if (diagnostics.path.status !== "valid") {
      throw new Error("Chemin du dépôt invalide ou non configuré.");
    }
    if (!diagnostics.build.ready) {
      throw new Error(
        "Le site statique n'est pas encore généré. Lancez d'abord un build (pnpm generate).",
      );
    }

    if (diagnostics.server.state === "running") {
      if (diagnostics.server.webDir === diagnostics.path.webDir) {
        return diagnostics.server;
      }
      await this.serverController.stop();
    }

    return this.serverController.start(
      diagnostics.path.outputDir,
      diagnostics.path.webDir,
      this.defaultPort,
    );
  }

  async stop(): Promise<void> {
    await this.serverController.stop();
  }

  async restart(): Promise<RunningWebappServerStatus> {
    await this.serverController.stop();
    return this.start();
  }

  async rebuild(): Promise<void> {
    await this.buildStatic();
  }

  private async requireValidPath(): Promise<
    Extract<WebappPathStatus, { status: "valid" }>
  > {
    const savedPath = await this.pathStore.getPath();
    const resolved = await resolveWebappPath(savedPath);
    if (resolved.status !== "valid") {
      throw new Error(
        resolved.status === "invalid"
          ? resolved.reason
          : "Configurez d'abord le chemin du dépôt Grimoire.",
      );
    }
    return resolved;
  }

  private async executeCommand(
    command: "install" | "generate",
    webDir: string,
  ): Promise<void> {
    const result = await this.commandRunner.run(command, webDir);
    if (result.exitCode !== 0) {
      const combined = [result.stderr, result.stdout]
        .filter((part) => part.trim().length > 0)
        .join("\n");
      const tailLogs = formatTailLogs(combined);
      const label = command === "install" ? "pnpm install" : "pnpm generate";
      throw new WebappCommandError(
        command,
        `Échec de ${label} (code ${result.exitCode}).`,
        tailLogs || "(aucune sortie capturée)",
      );
    }
  }
}
