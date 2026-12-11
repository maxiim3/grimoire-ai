import { spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import {
  CommandExecutionResult,
  RunningWebappServerStatus,
  WebappCommandRunner,
  WebappServerController,
} from "../application/webapp-manager";
import {
  DEFAULT_WEBAPP_PORT,
  WebappServerRecord,
  WebappServerStatus,
} from "../domain/webapp";

const SERVER_HOST = "127.0.0.1";
const STARTUP_TIMEOUT_MS = 5000;
const SHUTDOWN_TIMEOUT_MS = 2000;
const PORT_SCAN_ATTEMPTS = 25;

export function buildEnrichedPath(
  currentPath = process.env.PATH ?? "",
  homeDir = os.homedir(),
): string {
  const candidates = [
    path.dirname(process.execPath),
    path.join(homeDir, ".local", "share", "mise", "shims"),
    path.join(homeDir, ".volta", "bin"),
    path.join(homeDir, ".local", "bin"),
    "/opt/homebrew/bin",
    "/opt/homebrew/sbin",
    "/usr/local/bin",
    "/usr/bin",
    "/bin",
    ...currentPath.split(path.delimiter).filter((entry) => entry.length > 0),
  ];

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const entry of candidates) {
    if (!seen.has(entry)) {
      seen.add(entry);
      unique.push(entry);
    }
  }
  return unique.join(path.delimiter);
}

function isExecutable(filePath: string): boolean {
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function resolveBinary(
  binaryName: "node" | "pnpm",
  enrichedPath = buildEnrichedPath(),
): string {
  if (
    binaryName === "node" &&
    path.basename(process.execPath).startsWith("node") &&
    isExecutable(process.execPath)
  ) {
    return process.execPath;
  }

  for (const dir of enrichedPath.split(path.delimiter)) {
    if (!dir) {
      continue;
    }
    const fullPath = path.join(dir, binaryName);
    if (isExecutable(fullPath)) {
      return fullPath;
    }
  }

  return binaryName;
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function probeHttpServer(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request(
      { host, port, path: "/", method: "HEAD", timeout: 800 },
      (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
    req.end();
  });
}

function isPortAvailable(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

function pickEphemeralPort(host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once("error", reject);
    tester.once("listening", () => {
      const address = tester.address();
      const port =
        typeof address === "object" && address !== null ? address.port : 0;
      tester.close(() => resolve(port));
    });
    tester.listen(0, host);
  });
}

async function findAvailablePort(
  host: string,
  preferredPort: number,
): Promise<number> {
  for (let offset = 0; offset < PORT_SCAN_ATTEMPTS; offset += 1) {
    const candidate = preferredPort + offset;
    if (await isPortAvailable(host, candidate)) {
      return candidate;
    }
  }
  return pickEphemeralPort(host);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface NodeWebappServerControllerOptions {
  readonly stateFilePath: string;
  readonly serverScriptPath: string;
  readonly host?: string;
  readonly nodeBinary?: string;
}

export class NodeWebappServerController implements WebappServerController {
  private readonly stateFilePath: string;
  private readonly serverScriptPath: string;
  private readonly host: string;
  private readonly nodeBinary: string;

  constructor(options: NodeWebappServerControllerOptions) {
    this.stateFilePath = options.stateFilePath;
    this.serverScriptPath = options.serverScriptPath;
    this.host = options.host ?? SERVER_HOST;
    this.nodeBinary = options.nodeBinary ?? resolveBinary("node");
  }

  async getStatus(): Promise<WebappServerStatus> {
    const record = await this.readStateRecord();
    if (!record) {
      return { state: "stopped" };
    }

    const alive =
      isProcessAlive(record.pid) &&
      (await probeHttpServer(this.host, record.port));

    if (!alive) {
      await this.deleteStateRecord();
      return { state: "stopped" };
    }

    return {
      state: "running",
      pid: record.pid,
      port: record.port,
      url: `http://${this.host}:${record.port}`,
      webDir: record.webDir,
      startedAt: record.startedAt,
    };
  }

  async start(
    outputDir: string,
    webDir: string,
    preferredPort = DEFAULT_WEBAPP_PORT,
  ): Promise<RunningWebappServerStatus> {
    const port = await findAvailablePort(this.host, preferredPort);

    const child = spawn(
      this.nodeBinary,
      [
        this.serverScriptPath,
        "--root",
        outputDir,
        "--port",
        String(port),
        "--host",
        this.host,
      ],
      {
        detached: true,
        stdio: "ignore",
        env: { ...process.env, PATH: buildEnrichedPath() },
      },
    );

    if (!child.pid) {
      throw new Error("Impossible de démarrer le processus serveur statique.");
    }

    const pid = child.pid;
    child.unref();

    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    let ready = false;
    while (Date.now() < deadline) {
      if (!isProcessAlive(pid)) {
        throw new Error(
          `Le serveur statique s'est arrêté prématurément sur le port ${port}.`,
        );
      }
      if (await probeHttpServer(this.host, port)) {
        ready = true;
        break;
      }
      await sleep(80);
    }

    if (!ready) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        // Ignore if already exited.
      }
      throw new Error(
        `Le serveur statique n'a pas répondu sur http://${this.host}:${port} dans le délai imparti.`,
      );
    }

    const record: WebappServerRecord = {
      pid,
      port,
      webDir,
      startedAt: new Date().toISOString(),
    };
    await this.writeStateRecord(record);

    return {
      state: "running",
      pid: record.pid,
      port: record.port,
      url: `http://${this.host}:${record.port}`,
      webDir: record.webDir,
      startedAt: record.startedAt,
    };
  }

  async stop(): Promise<void> {
    const record = await this.readStateRecord();
    if (!record) {
      return;
    }

    if (isProcessAlive(record.pid)) {
      try {
        process.kill(record.pid, "SIGTERM");
      } catch {
        // Process already exited.
      }

      const deadline = Date.now() + SHUTDOWN_TIMEOUT_MS;
      while (Date.now() < deadline && isProcessAlive(record.pid)) {
        await sleep(60);
      }

      if (isProcessAlive(record.pid)) {
        try {
          process.kill(record.pid, "SIGKILL");
        } catch {
          // Process already exited.
        }
      }
    }

    await this.deleteStateRecord();
  }

  private async readStateRecord(): Promise<WebappServerRecord | null> {
    try {
      const raw = await readFile(this.stateFilePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<WebappServerRecord>;
      if (
        typeof parsed.pid !== "number" ||
        typeof parsed.port !== "number" ||
        typeof parsed.webDir !== "string" ||
        typeof parsed.startedAt !== "string"
      ) {
        return null;
      }
      return {
        pid: parsed.pid,
        port: parsed.port,
        webDir: parsed.webDir,
        startedAt: parsed.startedAt,
      };
    } catch {
      return null;
    }
  }

  private async writeStateRecord(record: WebappServerRecord): Promise<void> {
    await mkdir(path.dirname(this.stateFilePath), { recursive: true });
    await writeFile(
      this.stateFilePath,
      JSON.stringify(record, null, 2),
      "utf8",
    );
  }

  private async deleteStateRecord(): Promise<void> {
    await rm(this.stateFilePath, { force: true });
  }
}

export class PnpmWebappCommandRunner implements WebappCommandRunner {
  async run(
    command: "install" | "generate",
    webDir: string,
  ): Promise<CommandExecutionResult> {
    const enrichedPath = buildEnrichedPath();
    const pnpmBinary = resolveBinary("pnpm", enrichedPath);
    const args = command === "install" ? ["install"] : ["generate"];

    return new Promise((resolve) => {
      const child = spawn(pnpmBinary, args, {
        cwd: webDir,
        env: { ...process.env, PATH: enrichedPath },
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });

      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });

      child.on("error", (error) => {
        resolve({
          exitCode: 1,
          stdout,
          stderr: `${stderr}\n${error.message}`.trim(),
        });
      });

      child.on("close", (code) => {
        resolve({
          exitCode: code ?? 1,
          stdout,
          stderr,
        });
      });
    });
  }
}
