import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CommandExecutionResult,
  WebappCommandError,
  WebappCommandRunner,
  WebappManager,
  WebappPathStore,
} from "../src/application/webapp-manager";
import { getWebappActions } from "../src/domain/webapp";
import { NodeWebappServerController } from "../src/infrastructure/webapp-process-controller";

const SERVER_SCRIPT = path.resolve(process.cwd(), "assets/webapp-server.mjs");

class MemoryPathStore implements WebappPathStore {
  private value: string | null = null;

  async getPath(): Promise<string | null> {
    return this.value;
  }

  async setPath(webDir: string): Promise<void> {
    this.value = webDir;
  }
}

const tempDirs: string[] = [];
const controllersToStop: NodeWebappServerController[] = [];
const serversToClose: net.Server[] = [];

async function createTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function createFakeRepo(options?: {
  withNodeModules?: boolean;
  withBuild?: boolean;
}): Promise<{ repoDir: string; webDir: string; outputDir: string }> {
  const repoDir = await createTempDir("grimoire-repo-");
  const webDir = path.join(repoDir, "web");
  const outputDir = path.join(webDir, ".output", "public");

  await mkdir(webDir, { recursive: true });
  await writeFile(
    path.join(webDir, "package.json"),
    JSON.stringify({ name: "grimoire-web", private: true }),
    "utf8",
  );

  if (options?.withNodeModules) {
    await mkdir(path.join(webDir, "node_modules"), { recursive: true });
  }

  if (options?.withBuild) {
    await mkdir(outputDir, { recursive: true });
    await writeFile(
      path.join(outputDir, "index.html"),
      "<html><body>Grimoire Webapp</body></html>",
      "utf8",
    );
  }

  return { repoDir, webDir, outputDir };
}

function occupyPort(): Promise<{ server: net.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      serversToClose.push(server);
      const addr = server.address();
      const port = typeof addr === "object" && addr !== null ? addr.port : 0;
      resolve({ server, port });
    });
  });
}

afterEach(async () => {
  for (const controller of controllersToStop.splice(0)) {
    await controller.stop();
  }
  for (const server of serversToClose.splice(0)) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe("WebappManager integration (real FS + real detached static server)", () => {
  it("validates repo root or web/ path, rejects invalid folders, and computes guided actions", async () => {
    const { repoDir, webDir } = await createFakeRepo();
    const invalidDir = await createTempDir("grimoire-not-webapp-");
    const supportDir = await createTempDir("grimoire-support-");

    const pathStore = new MemoryPathStore();
    const controller = new NodeWebappServerController({
      stateFilePath: path.join(supportDir, "webapp-server.json"),
      serverScriptPath: SERVER_SCRIPT,
    });
    controllersToStop.push(controller);

    const commandRunner: WebappCommandRunner = {
      async run(command, cwd): Promise<CommandExecutionResult> {
        if (command === "install") {
          await mkdir(path.join(cwd, "node_modules"), { recursive: true });
        } else {
          const out = path.join(cwd, ".output", "public");
          await mkdir(out, { recursive: true });
          await writeFile(path.join(out, "index.html"), "<html>Built</html>");
        }
        return { exitCode: 0, stdout: "ok", stderr: "" };
      },
    };

    const manager = new WebappManager({
      pathStore,
      commandRunner,
      serverController: controller,
    });

    // Missing path -> configure-path primary action
    const initial = await manager.inspect();
    expect(initial.path.status).toBe("missing");
    expect(getWebappActions(initial)[0]?.id).toBe("configure-path");

    // Invalid directory rejected
    await expect(manager.validateAndSavePath(invalidDir)).rejects.toThrow(
      "grimoire-web",
    );

    // Repo root accepted and normalized to web/
    const saved = await manager.validateAndSavePath(repoDir);
    expect(saved).toBe(webDir);

    const afterPath = await manager.inspect();
    expect(afterPath.path.status).toBe("valid");
    expect(afterPath.dependenciesInstalled).toBe(false);
    expect(afterPath.build.ready).toBe(false);
    expect(getWebappActions(afterPath)[0]?.id).toBe("install-and-build");

    // Install only -> build primary action
    await manager.installDependencies();
    const afterInstall = await manager.inspect();
    expect(afterInstall.dependenciesInstalled).toBe(true);
    expect(afterInstall.build.ready).toBe(false);
    expect(getWebappActions(afterInstall)[0]?.id).toBe("build");

    // Build -> start-and-open primary action
    await manager.buildStatic();
    const afterBuild = await manager.inspect();
    expect(afterBuild.build.ready).toBe(true);
    expect(getWebappActions(afterBuild)[0]?.id).toBe("start-and-open");
  });

  it("surfaces tail logs via WebappCommandError when pnpm install or generate fails", async () => {
    const { webDir } = await createFakeRepo({ withNodeModules: true });
    const supportDir = await createTempDir("grimoire-support-");

    const pathStore = new MemoryPathStore();
    await pathStore.setPath(webDir);

    const controller = new NodeWebappServerController({
      stateFilePath: path.join(supportDir, "webapp-server.json"),
      serverScriptPath: SERVER_SCRIPT,
    });
    controllersToStop.push(controller);

    const failingRunner: WebappCommandRunner = {
      async run(): Promise<CommandExecutionResult> {
        return {
          exitCode: 1,
          stdout: "step 1\nstep 2",
          stderr: "ERR_BUILD_FAILED: missing module",
        };
      },
    };

    const manager = new WebappManager({
      pathStore,
      commandRunner: failingRunner,
      serverController: controller,
    });

    await expect(manager.buildStatic()).rejects.toBeInstanceOf(
      WebappCommandError,
    );
    try {
      await manager.buildStatic();
    } catch (error) {
      expect(error).toBeInstanceOf(WebappCommandError);
      expect((error as WebappCommandError).tailLogs).toContain(
        "ERR_BUILD_FAILED",
      );
    }
  });

  it("starts a real detached server, falls back when preferred port is busy, cleans up stale PIDs, and stops cleanly", async () => {
    const { webDir } = await createFakeRepo({
      withNodeModules: true,
      withBuild: true,
    });
    const supportDir = await createTempDir("grimoire-support-");
    const stateFilePath = path.join(supportDir, "webapp-server.json");

    const pathStore = new MemoryPathStore();
    await pathStore.setPath(webDir);

    const busy = await occupyPort();

    const controller = new NodeWebappServerController({
      stateFilePath,
      serverScriptPath: SERVER_SCRIPT,
    });
    controllersToStop.push(controller);

    const noopRunner: WebappCommandRunner = {
      async run() {
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    };

    const manager = new WebappManager({
      pathStore,
      commandRunner: noopRunner,
      serverController: controller,
      defaultPort: busy.port,
    });

    // Starts on fallback port because busy.port is occupied
    const started = await manager.start();
    expect(started.state).toBe("running");
    expect(started.port).not.toBe(busy.port);

    // Real HTTP response from detached server
    const res = await fetch(`${started.url}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Grimoire Webapp");

    // Idempotent start returns same running instance
    const startedAgain = await manager.start();
    expect(startedAgain.pid).toBe(started.pid);
    expect(startedAgain.port).toBe(started.port);

    // Inspect reports running and primary action open-browser
    const runningDiag = await manager.inspect();
    expect(runningDiag.server.state).toBe("running");
    expect(getWebappActions(runningDiag)[0]?.id).toBe("open-browser");

    // Stop cleanly kills process and removes state file
    await manager.stop();
    const stoppedDiag = await manager.inspect();
    expect(stoppedDiag.server.state).toBe("stopped");
    await expect(readFile(stateFilePath, "utf8")).rejects.toThrow();

    // Stale/dead PID in state file is automatically cleaned up on inspect
    await writeFile(
      stateFilePath,
      JSON.stringify({
        pid: 999999,
        port: started.port,
        webDir,
        startedAt: new Date().toISOString(),
      }),
      "utf8",
    );
    const cleanedDiag = await manager.inspect();
    expect(cleanedDiag.server.state).toBe("stopped");
    await expect(readFile(stateFilePath, "utf8")).rejects.toThrow();
  });
});
