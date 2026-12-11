import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

const ASSET_EXTENSIONS = new Set([
  ".css",
  ".ico",
  ".jpeg",
  ".jpg",
  ".js",
  ".json",
  ".map",
  ".mjs",
  ".png",
  ".svg",
  ".txt",
  ".webmanifest",
  ".webp",
  ".woff",
  ".woff2",
  ".xml",
]);

const NO_CACHE_BASENAMES = new Set([
  "sw.js",
  "manifest.webmanifest",
  "catalog-index.json",
  "catalog-manifest.json",
]);

function parseArgs(argv) {
  let rootDir = "";
  let port = 4173;
  let host = "127.0.0.1";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--root" && next) {
      rootDir = path.resolve(next);
      i += 1;
    } else if (arg === "--port" && next) {
      port = Number.parseInt(next, 10);
      i += 1;
    } else if (arg === "--host" && next) {
      host = next;
      i += 1;
    }
  }

  if (!rootDir) {
    throw new Error("Missing required --root <directory> argument.");
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid --port value: ${String(port)}`);
  }

  return { rootDir, port, host };
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] ?? "application/octet-stream";
}

function getCacheControl(urlPathname, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath).toLowerCase();

  if (ext === ".html" || NO_CACHE_BASENAMES.has(base)) {
    return "no-cache";
  }

  if (
    urlPathname.startsWith("/_nuxt/") ||
    urlPathname.startsWith("/chunks/") ||
    urlPathname.startsWith("/buckets/")
  ) {
    return "public, max-age=31536000, immutable";
  }

  return "no-cache";
}

function isAssetRequest(urlPathname) {
  if (urlPathname.startsWith("/_nuxt/")) {
    return true;
  }
  const ext = path.extname(urlPathname).toLowerCase();
  return ext.length > 0 && ASSET_EXTENSIONS.has(ext);
}

function isPromptRoute(urlPathname) {
  return urlPathname === "/prompts" || urlPathname.startsWith("/prompts/");
}

function hasUnsafePathSegment(rawPathname) {
  const segments = rawPathname.split("/");
  for (const segment of segments) {
    if (segment === "") {
      continue;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return "invalid";
    }
    if (
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      decoded.includes("\0")
    ) {
      return "traversal";
    }
  }
  return null;
}

async function statIfExists(filePath) {
  try {
    return await stat(filePath);
  } catch {
    return null;
  }
}

function isInsideRoot(rootDir, candidatePath) {
  const relative = path.relative(rootDir, candidatePath);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

function sendText(res, statusCode, body, cacheControl = "no-store") {
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": cacheControl,
  });
  res.end(body);
}

function serveFile(req, res, filePath, urlPathname, statusCode) {
  const headers = {
    "Content-Type": getContentType(filePath),
    "Cache-Control": getCacheControl(urlPathname, filePath),
  };

  res.writeHead(statusCode, headers);

  if (req.method === "HEAD") {
    res.end();
    return;
  }

  const stream = createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      sendText(res, 500, "Internal Server Error");
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

async function handleRequest(rootDir, req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendText(res, 405, "Method Not Allowed");
    return;
  }

  const rawUrl = req.url ?? "/";
  const rawPathname = rawUrl.split("?")[0] ?? "/";
  const safetyIssue = hasUnsafePathSegment(rawPathname);
  if (safetyIssue === "invalid") {
    sendText(res, 400, "Bad Request");
    return;
  }
  if (safetyIssue === "traversal") {
    sendText(res, 403, "Forbidden");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    sendText(res, 400, "Bad Request");
    return;
  }

  const candidatePath = path.resolve(rootDir, `.${pathname}`);
  if (!isInsideRoot(rootDir, candidatePath)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  const candidateStat = await statIfExists(candidatePath);
  if (candidateStat?.isFile()) {
    serveFile(req, res, candidatePath, pathname, 200);
    return;
  }

  if (candidateStat?.isDirectory()) {
    const dirIndex = path.join(candidatePath, "index.html");
    const dirIndexStat = await statIfExists(dirIndex);
    if (dirIndexStat?.isFile()) {
      serveFile(req, res, dirIndex, pathname, 200);
      return;
    }
  }

  // Never fallback missing /_nuxt/* or asset extensions to HTML (prevents SW HTML poisoning).
  if (isAssetRequest(pathname)) {
    sendText(res, 404, "Not Found", "no-store");
    return;
  }

  if (isPromptRoute(pathname)) {
    const spaFallback = path.join(rootDir, "200.html");
    const spaFallbackStat = await statIfExists(spaFallback);
    if (spaFallbackStat?.isFile()) {
      serveFile(req, res, spaFallback, "/200.html", 200);
      return;
    }
  }

  const notFoundPage = path.join(rootDir, "404.html");
  const notFoundStat = await statIfExists(notFoundPage);
  if (notFoundStat?.isFile()) {
    serveFile(req, res, notFoundPage, "/404.html", 404);
    return;
  }

  sendText(res, 404, "Not Found", "no-cache");
}

function main() {
  const { rootDir, port, host } = parseArgs(process.argv.slice(2));

  const server = http.createServer((req, res) => {
    void handleRequest(rootDir, req, res);
  });

  const shutdown = () => {
    const forceTimer = setTimeout(() => {
      process.exit(0);
    }, 1000);
    forceTimer.unref();
    server.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  server.on("error", (error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });

  server.listen(port, host, () => {
    const address = server.address();
    const actualPort =
      typeof address === "object" && address !== null ? address.port : port;
    process.stdout.write(
      `${JSON.stringify({ status: "ready", host, port: actualPort })}\n`,
    );
  });
}

main();
