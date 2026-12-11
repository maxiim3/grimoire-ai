import { spawn, ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SERVER_SCRIPT = path.resolve(process.cwd(), "assets/webapp-server.mjs");

interface StartedServer {
  readonly proc: ChildProcess;
  readonly port: number;
  readonly baseUrl: string;
}

const tempDirs: string[] = [];
const runningProcs: ChildProcess[] = [];

async function createStaticSite(
  files: Record<string, string>,
): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "grimoire-webapp-srv-"));
  tempDirs.push(dir);
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(dir, relPath);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, "utf8");
  }
  return dir;
}

function startStaticServer(rootDir: string): Promise<StartedServer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      process.execPath,
      [SERVER_SCRIPT, "--root", rootDir, "--port", "0", "--host", "127.0.0.1"],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    runningProcs.push(proc);

    let stdout = "";
    let stderr = "";

    const timeout = setTimeout(() => {
      reject(new Error(`Server did not start in time. stderr=${stderr}`));
    }, 5000);

    proc.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      const newlineIndex = stdout.indexOf("\n");
      if (newlineIndex !== -1) {
        clearTimeout(timeout);
        const line = stdout.slice(0, newlineIndex);
        const payload = JSON.parse(line) as { host: string; port: number };
        resolve({
          proc,
          port: payload.port,
          baseUrl: `http://${payload.host}:${payload.port}`,
        });
      }
    });

    proc.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    proc.on("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Server exited early with code ${code}: ${stderr}`));
    });
  });
}

function stopProcess(proc: ChildProcess): Promise<number | null> {
  return new Promise((resolve) => {
    if (proc.exitCode !== null) {
      resolve(proc.exitCode);
      return;
    }
    proc.once("exit", (code) => resolve(code));
    proc.kill("SIGTERM");
  });
}

afterEach(async () => {
  for (const proc of runningProcs.splice(0)) {
    await stopProcess(proc);
  }
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe("Embedded static webapp server (assets/webapp-server.mjs)", () => {
  it("serves index.html, clean /prompts/<id> routes, 200.html SPA fallback for unprerendered prompts, and 404.html for unknown routes", async () => {
    const rootDir = await createStaticSite({
      "index.html": "<html><body>Home</body></html>",
      "200.html": "<html><body>SPA Shell</body></html>",
      "404.html": "<html><body>Not Found Page</body></html>",
      "prompts/debug/index.html": "<html><body>Debug Prompt</body></html>",
    });

    const server = await startStaticServer(rootDir);

    const homeRes = await fetch(`${server.baseUrl}/`);
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get("content-type")).toContain("text/html");
    expect(homeRes.headers.get("cache-control")).toBe("no-cache");
    expect(await homeRes.text()).toContain("Home");

    const prerenderedPrompt = await fetch(`${server.baseUrl}/prompts/debug`);
    expect(prerenderedPrompt.status).toBe(200);
    expect(await prerenderedPrompt.text()).toContain("Debug Prompt");

    const dynamicPrompt = await fetch(`${server.baseUrl}/prompts/prompt-9999`);
    expect(dynamicPrompt.status).toBe(200);
    expect(dynamicPrompt.headers.get("cache-control")).toBe("no-cache");
    expect(await dynamicPrompt.text()).toContain("SPA Shell");

    const unknown = await fetch(`${server.baseUrl}/unknown-route`);
    expect(unknown.status).toBe(404);
    expect(await unknown.text()).toContain("Not Found Page");
  });

  it("never falls back missing /_nuxt/* or asset extensions (.json/.js/.css) to 200.html", async () => {
    const rootDir = await createStaticSite({
      "index.html": "<html>Home</html>",
      "200.html": "<html>SPA Shell</html>",
      "404.html": "<html>404 HTML</html>",
    });

    const server = await startStaticServer(rootDir);

    for (const missingPath of [
      "/_nuxt/missing.js",
      "/prompts/missing.json",
      "/prompts/script.js",
      "/styles/missing.css",
    ]) {
      const res = await fetch(`${server.baseUrl}${missingPath}`);
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("text/plain");
      expect(await res.text()).toBe("Not Found");
    }
  });

  it("sets PWA MIME types and Cache-Control headers (no-cache on sw/manifest/index/catalog-manifest, immutable on /_nuxt/* and chunks/*)", async () => {
    const rootDir = await createStaticSite({
      "sw.js": "self.addEventListener('fetch', () => {});",
      "manifest.webmanifest": '{"name":"Grimoire"}',
      "catalog-index.json": "[]",
      "catalog-manifest.json": '{"version":1}',
      "_nuxt/entry.abc123.js": "console.log('ok');",
      "chunks/bucket-0.deadbeef.json": '{"items":[]}',
    });

    const server = await startStaticServer(rootDir);

    const manifestRes = await fetch(`${server.baseUrl}/manifest.webmanifest`);
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers.get("content-type")).toContain(
      "application/manifest+json",
    );
    expect(manifestRes.headers.get("cache-control")).toBe("no-cache");

    for (const noCachePath of [
      "/sw.js",
      "/catalog-index.json",
      "/catalog-manifest.json",
    ]) {
      const res = await fetch(`${server.baseUrl}${noCachePath}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-cache");
    }

    for (const immutablePath of [
      "/_nuxt/entry.abc123.js",
      "/chunks/bucket-0.deadbeef.json",
    ]) {
      const res = await fetch(`${server.baseUrl}${immutablePath}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe(
        "public, max-age=31536000, immutable",
      );
    }
  });

  it("blocks path traversal attempts and exits cleanly on SIGTERM", async () => {
    const rootDir = await createStaticSite({
      "index.html": "<html>Home</html>",
    });

    const server = await startStaticServer(rootDir);

    const rawRequestStatus = (rawPath: string): Promise<number> =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            hostname: "127.0.0.1",
            port: server.port,
            path: rawPath,
            method: "GET",
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on("error", reject);
        req.end();
      });

    expect(await rawRequestStatus("/../secret.txt")).toBe(403);
    expect(await rawRequestStatus("/%2e%2e/secret.txt")).toBe(403);

    const exitCode = await stopProcess(server.proc);
    expect(exitCode).toBe(0);
  });
});
