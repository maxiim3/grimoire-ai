import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { normalizeBaseUrl } from "../shared/base-url.ts";

export { normalizeBaseUrl };

const TEMPLATE_CHECK_EXTENSIONS = new Set([".html", ".json", ".sql", ".txt"]);
const CDN_CHECK_EXTENSIONS = new Set([".html", ".js", ".mjs", ".css", ".json"]);
const FORBIDDEN_CDN_HOSTS = [
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "api.iconify.design",
];
const ALLOWED_CSP_SOURCES = new Set([
  "'self'",
  "'unsafe-inline'",
  "'none'",
  "data:",
]);

export const SKILL_SNAPSHOT_OUTPUT_FILE = "skills-snapshot.json";
export const DEFAULT_MAX_CLIENT_JS_GZIP_BYTES = 120 * 1024;
export const DEFAULT_MAX_INDEX_GZIP_BYTES = 100 * 1024;
export const DEFAULT_PRERENDER_THRESHOLD = 200;

function collectFilesRecursive(dir) {
  const files = [];
  if (!existsSync(dir)) {
    return files;
  }

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursive(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

function hasPrefixedAssetOrLink(html, baseURL) {
  return (
    html.includes(`href="${baseURL}`) ||
    html.includes(`src="${baseURL}`) ||
    html.includes(`href='${baseURL}`) ||
    html.includes(`src='${baseURL}`)
  );
}

function readJsonSafe(filePath, label, errors) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    errors.push(
      `Failed to parse JSON in ${label}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

function verifyCatalogArtifacts({
  outputDir,
  publishedIds,
  maxIndexGzipBytes,
  errors,
}) {
  const manifestPath = join(outputDir, "catalog-manifest.json");
  if (!existsSync(manifestPath)) {
    return { indexGzipBytes: 0, bucketCount: 0 };
  }

  const manifest = readJsonSafe(manifestPath, "catalog-manifest.json", errors);
  if (!manifest || typeof manifest !== "object") {
    return { indexGzipBytes: 0, bucketCount: 0 };
  }

  if (manifest.schemaVersion !== 1) {
    errors.push(
      `Invalid catalog-manifest.json schemaVersion: expected 1, got ${String(manifest.schemaVersion)}`,
    );
  }
  if (typeof manifest.buildId !== "string" || manifest.buildId.length === 0) {
    errors.push("Missing or empty buildId in catalog-manifest.json");
  }
  if (manifest.promptCount !== publishedIds.length) {
    errors.push(
      `Manifest promptCount mismatch: expected ${publishedIds.length}, got ${String(manifest.promptCount)}`,
    );
  }
  if (!Array.isArray(manifest.buckets)) {
    errors.push("Missing buckets array in catalog-manifest.json");
    return { indexGzipBytes: 0, bucketCount: 0 };
  }
  if (manifest.bucketCount !== manifest.buckets.length) {
    errors.push(
      `Manifest bucketCount mismatch: expected ${manifest.buckets.length}, got ${String(manifest.bucketCount)}`,
    );
  }

  let indexGzipBytes = 0;
  const expectedBucketByPromptId = new Map();

  if (
    typeof manifest.indexFile !== "string" ||
    manifest.indexFile.length === 0
  ) {
    errors.push("Missing indexFile in catalog-manifest.json");
  } else {
    const indexPath = join(outputDir, manifest.indexFile);
    if (!existsSync(indexPath)) {
      errors.push(`Missing catalog index file: ${manifest.indexFile}`);
    } else {
      const indexRawBuffer = readFileSync(indexPath);
      indexGzipBytes = gzipSync(indexRawBuffer).length;
      if (indexGzipBytes >= maxIndexGzipBytes) {
        errors.push(
          `Catalog index gzip budget exceeded: ${(indexGzipBytes / 1024).toFixed(2)} kB >= ${(maxIndexGzipBytes / 1024).toFixed(2)} kB (${manifest.indexFile})`,
        );
      }

      const index = readJsonSafe(indexPath, manifest.indexFile, errors);
      if (index && typeof index === "object") {
        if (index.schemaVersion !== 1) {
          errors.push(
            `Invalid ${manifest.indexFile} schemaVersion: expected 1, got ${String(index.schemaVersion)}`,
          );
        }
        if (index.buildId !== manifest.buildId) {
          errors.push(
            `Index buildId mismatch: expected "${manifest.buildId}", got "${String(index.buildId)}"`,
          );
        }
        if (!Array.isArray(index.prompts)) {
          errors.push(`Missing prompts array in ${manifest.indexFile}`);
        } else {
          const indexIds = [];
          for (const prompt of index.prompts) {
            if (
              prompt &&
              typeof prompt === "object" &&
              Object.prototype.hasOwnProperty.call(prompt, "rawContent")
            ) {
              errors.push(
                `Forbidden "rawContent" field found in ${manifest.indexFile} for Prompt "${String(prompt.id)}"`,
              );
            }
            if (typeof prompt?.id === "string") {
              indexIds.push(prompt.id);
              expectedBucketByPromptId.set(prompt.id, prompt.bucketId);
            }
          }

          const sortedIndexIds = [...indexIds].sort((a, b) =>
            a.localeCompare(b, "en"),
          );
          if (
            sortedIndexIds.length !== publishedIds.length ||
            sortedIndexIds.some((id, idx) => id !== publishedIds[idx])
          ) {
            errors.push(
              `Index prompt IDs do not match published Prompts in ${manifest.indexFile}`,
            );
          }
        }
      }
    }
  }

  const seenDocIds = new Set();

  for (const entry of manifest.buckets) {
    if (!entry || typeof entry.file !== "string") {
      errors.push("Invalid bucket entry in catalog-manifest.json");
      continue;
    }

    const bucketPath = join(outputDir, entry.file);
    if (!existsSync(bucketPath)) {
      errors.push(`Missing catalog bucket file: ${entry.file}`);
      continue;
    }

    const bucket = readJsonSafe(bucketPath, entry.file, errors);
    if (!bucket || typeof bucket !== "object") {
      continue;
    }

    if (bucket.schemaVersion !== 1) {
      errors.push(
        `Invalid ${entry.file} schemaVersion: expected 1, got ${String(bucket.schemaVersion)}`,
      );
    }
    if (bucket.buildId !== manifest.buildId) {
      errors.push(
        `Bucket ${entry.file} buildId mismatch: expected "${manifest.buildId}", got "${String(bucket.buildId)}"`,
      );
    }
    if (bucket.bucketId !== entry.bucketId) {
      errors.push(
        `Bucket ${entry.file} bucketId mismatch: expected ${String(entry.bucketId)}, got ${String(bucket.bucketId)}`,
      );
    }
    if (!Array.isArray(bucket.documents)) {
      errors.push(`Missing documents array in ${entry.file}`);
      continue;
    }
    if (bucket.documents.length !== entry.count) {
      errors.push(
        `Bucket ${entry.file} document count mismatch: expected ${String(entry.count)}, got ${bucket.documents.length}`,
      );
    }

    for (const doc of bucket.documents) {
      if (
        !doc ||
        typeof doc.id !== "string" ||
        typeof doc.rawContent !== "string" ||
        doc.rawContent.length === 0 ||
        typeof doc.previewText !== "string" ||
        typeof doc.isTruncated !== "boolean"
      ) {
        errors.push(`Invalid PromptDocument in ${entry.file}`);
        continue;
      }
      if (seenDocIds.has(doc.id)) {
        errors.push(`Duplicate PromptDocument "${doc.id}" across buckets`);
      }
      seenDocIds.add(doc.id);

      const expectedBucketId = expectedBucketByPromptId.get(doc.id);
      if (
        expectedBucketId !== undefined &&
        expectedBucketId !== bucket.bucketId
      ) {
        errors.push(
          `Prompt "${doc.id}" is in bucket ${bucket.bucketId} but index references bucket ${expectedBucketId}`,
        );
      }
    }
  }

  if (seenDocIds.size !== publishedIds.length) {
    errors.push(
      `Bucket document coverage mismatch: expected ${publishedIds.length} unique Prompts, found ${seenDocIds.size}`,
    );
  }

  return {
    indexGzipBytes,
    bucketCount: manifest.buckets.length,
  };
}

function verifyPwaArtifacts({ outputDir, baseURL, errors }) {
  const manifestPath = join(outputDir, "manifest.webmanifest");
  if (existsSync(manifestPath)) {
    const pwaManifest = readJsonSafe(
      manifestPath,
      "manifest.webmanifest",
      errors,
    );
    if (pwaManifest && typeof pwaManifest === "object") {
      if (pwaManifest.start_url !== baseURL) {
        errors.push(
          `PWA manifest start_url mismatch: expected "${baseURL}", got "${String(pwaManifest.start_url)}"`,
        );
      }
      if (pwaManifest.scope !== baseURL) {
        errors.push(
          `PWA manifest scope mismatch: expected "${baseURL}", got "${String(pwaManifest.scope)}"`,
        );
      }
      if (!Array.isArray(pwaManifest.icons) || pwaManifest.icons.length === 0) {
        errors.push("PWA manifest missing icons array");
      } else {
        for (const icon of pwaManifest.icons) {
          if (!icon || typeof icon.src !== "string" || icon.src.length === 0) {
            errors.push("Invalid icon entry in manifest.webmanifest");
            continue;
          }
          if (!icon.src.startsWith(baseURL)) {
            errors.push(
              `PWA manifest icon src "${icon.src}" must be prefixed with baseURL "${baseURL}"`,
            );
            continue;
          }
          const relIconPath = icon.src.slice(baseURL.length);
          const fullIconPath = join(outputDir, relIconPath);
          if (!existsSync(fullIconPath)) {
            errors.push(
              `Missing PWA manifest icon file on disk: ${relIconPath} (from "${icon.src}")`,
            );
          }
        }
      }
    }
  }

  const indexPath = join(outputDir, "index.html");
  if (existsSync(indexPath)) {
    const indexHtml = readFileSync(indexPath, "utf8");
    const expectedManifestHref = `${baseURL}manifest.webmanifest`;
    const hasManifestLink =
      indexHtml.includes(`href="${expectedManifestHref}"`) ||
      indexHtml.includes(`href='${expectedManifestHref}'`);
    if (!hasManifestLink) {
      errors.push(
        `Missing <link rel="manifest" href="${expectedManifestHref}"> in index.html`,
      );
    }
  }

  const swPath = join(outputDir, "sw.js");
  if (existsSync(swPath)) {
    const swContent = readFileSync(swPath, "utf8");
    if (baseURL !== "/" && !swContent.includes(baseURL)) {
      errors.push(
        `Expected sw.js to reference normalized baseURL "${baseURL}"`,
      );
    }
    if (/["'][^"']*chunks\/bucket-[^"']*["']/.test(swContent)) {
      errors.push(
        `Forbidden precache of "chunks/bucket-" detected in sw.js (must be runtime CacheFirst only)`,
      );
    }
  }
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&");
}

function extractCspMetaContent(html) {
  const metaTagPattern = /<meta\b[^>]*>/gi;
  for (const match of html.matchAll(metaTagPattern)) {
    const tag = match[0];
    if (!/\bhttp-equiv\s*=\s*["']Content-Security-Policy["']/i.test(tag)) {
      continue;
    }
    const contentMatch = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (!contentMatch) {
      return "";
    }
    return decodeHtmlEntities(contentMatch[1] ?? contentMatch[2] ?? "").trim();
  }
  return null;
}

function verifyCspMeta({ outputDir, errors }) {
  const indexPath = join(outputDir, "index.html");
  if (!existsSync(indexPath)) {
    return;
  }

  const indexHtml = readFileSync(indexPath, "utf8");
  const cspContent = extractCspMetaContent(indexHtml);
  if (cspContent === null || cspContent.length === 0) {
    errors.push(
      `Missing <meta http-equiv="Content-Security-Policy" content="..."> in index.html`,
    );
    return;
  }

  if (/unsafe-eval/i.test(cspContent)) {
    errors.push(
      `Forbidden "unsafe-eval" directive found in Content-Security-Policy of index.html`,
    );
  }

  const directives = cspContent
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  for (const directive of directives) {
    const tokens = directive.split(/\s+/);
    const directiveName = tokens[0]?.toLowerCase() ?? "";
    const sources = tokens.slice(1);

    if (directiveName === "frame-ancestors") {
      errors.push(
        `Forbidden "frame-ancestors" directive in <meta> Content-Security-Policy of index.html (ignored by browsers in meta tags)`,
      );
      continue;
    }

    for (const source of sources) {
      if (!ALLOWED_CSP_SOURCES.has(source)) {
        errors.push(
          `Disallowed Content-Security-Policy source "${source}" in directive "${directiveName}" of index.html`,
        );
      }
    }
  }
}

export function verifyStaticOutput({
  outputDir,
  promptsDir,
  baseURL: rawBaseUrl = "/",
  maxClientJsGzipBytes = DEFAULT_MAX_CLIENT_JS_GZIP_BYTES,
  maxIndexGzipBytes = DEFAULT_MAX_INDEX_GZIP_BYTES,
  prerenderThreshold = DEFAULT_PRERENDER_THRESHOLD,
}) {
  const errors = [];
  const baseURL = normalizeBaseUrl(rawBaseUrl);

  if (!existsSync(outputDir)) {
    return {
      ok: false,
      errors: [`Static output directory does not exist: ${outputDir}`],
      publishedPromptCount: 0,
      baseURL,
      metrics: {
        clientJsGzipBytes: 0,
        indexGzipBytes: 0,
        totalOutputBytes: 0,
        bucketCount: 0,
      },
    };
  }

  const publishedIds = readdirSync(promptsDir)
    .filter((name) => name.toLowerCase().endsWith(".md"))
    .filter((name) => !name.startsWith("_"))
    .map((name) => name.replace(/\.md$/i, ""))
    .sort((a, b) => a.localeCompare(b, "en"));

  for (const requiredFile of [
    "index.html",
    "200.html",
    "404.html",
    ".nojekyll",
    "catalog-manifest.json",
    "manifest.webmanifest",
    "sw.js",
  ]) {
    const fullPath = join(outputDir, requiredFile);
    if (!existsSync(fullPath)) {
      errors.push(`Missing required static file: ${requiredFile}`);
    }
  }

  const shouldExpectPrerenderedPromptPages =
    publishedIds.length <= prerenderThreshold;
  if (shouldExpectPrerenderedPromptPages) {
    for (const id of publishedIds) {
      const relPage = join("prompts", id, "index.html");
      const fullPath = join(outputDir, relPage);
      if (!existsSync(fullPath)) {
        errors.push(`Missing generated Prompt detail page: ${relPage}`);
      }
    }
  }

  if (
    baseURL !== "/" &&
    existsSync(join(outputDir, SKILL_SNAPSHOT_OUTPUT_FILE))
  ) {
    errors.push(
      `Personal skills snapshot must never be published: ${SKILL_SNAPSHOT_OUTPUT_FILE}`,
    );
  }

  const allFiles = collectFilesRecursive(outputDir);
  let clientJsGzipBytes = 0;
  let totalOutputBytes = 0;

  for (const filePath of allFiles) {
    const relPath = relative(outputDir, filePath).replace(/\\/g, "/");
    const ext = extname(filePath).toLowerCase();
    totalOutputBytes += statSync(filePath).size;

    if (ext === ".wasm" || /sqlite/i.test(relPath)) {
      errors.push(`Forbidden sqlite/wasm file found in output: ${relPath}`);
    }

    if (relPath.startsWith("_nuxt/") && (ext === ".js" || ext === ".mjs")) {
      clientJsGzipBytes += gzipSync(readFileSync(filePath)).length;
    }

    const needsTemplateCheck = TEMPLATE_CHECK_EXTENSIONS.has(ext);
    const needsCdnCheck = CDN_CHECK_EXTENSIONS.has(ext);
    if (needsTemplateCheck || needsCdnCheck) {
      const content = readFileSync(filePath, "utf8");
      if (needsTemplateCheck && content.includes("_template")) {
        errors.push(`Unexpected "_template" reference found in ${relPath}`);
      }

      if (needsCdnCheck) {
        for (const forbiddenHost of FORBIDDEN_CDN_HOSTS) {
          if (content.includes(forbiddenHost)) {
            errors.push(
              `Forbidden external CDN URL "${forbiddenHost}" found in ${relPath}`,
            );
          }
        }
      }
    }
  }

  if (clientJsGzipBytes >= maxClientJsGzipBytes) {
    errors.push(
      `Client JS gzip budget exceeded: ${(clientJsGzipBytes / 1024).toFixed(2)} kB >= ${(maxClientJsGzipBytes / 1024).toFixed(2)} kB`,
    );
  }

  const { indexGzipBytes, bucketCount } = verifyCatalogArtifacts({
    outputDir,
    publishedIds,
    maxIndexGzipBytes,
    errors,
  });

  verifyPwaArtifacts({
    outputDir,
    baseURL,
    errors,
  });

  verifyCspMeta({
    outputDir,
    errors,
  });

  if (baseURL !== "/") {
    const pagesToCheck = ["index.html", "200.html", "404.html"];
    if (shouldExpectPrerenderedPromptPages && publishedIds.length > 0) {
      pagesToCheck.push(join("prompts", publishedIds[0], "index.html"));
    }

    for (const relPage of pagesToCheck) {
      const fullPath = join(outputDir, relPage);
      if (!existsSync(fullPath)) {
        continue;
      }
      const html = readFileSync(fullPath, "utf8");
      if (!hasPrefixedAssetOrLink(html, baseURL)) {
        errors.push(
          `Expected normalized baseURL prefix "${baseURL}" for assets/links in ${relPage}`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    publishedPromptCount: publishedIds.length,
    baseURL,
    metrics: {
      clientJsGzipBytes,
      indexGzipBytes,
      totalOutputBytes,
      bucketCount,
    },
  };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === currentFile) {
  const webDir = resolve(currentFile, "../..");
  const outputDir = resolve(webDir, ".output/public");
  const promptsDir = resolve(webDir, "../assets/prompts");
  const baseURL = process.env.NUXT_APP_BASE_URL ?? "/";
  const parsedThreshold = Number.parseInt(
    process.env.NUXT_PRERENDER_THRESHOLD ?? "",
    10,
  );
  const prerenderThreshold =
    Number.isInteger(parsedThreshold) && parsedThreshold >= 0
      ? parsedThreshold
      : DEFAULT_PRERENDER_THRESHOLD;

  const result = verifyStaticOutput({
    outputDir,
    promptsDir,
    baseURL,
    prerenderThreshold,
  });
  if (!result.ok) {
    console.error("Static output verification failed:");
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  const { clientJsGzipBytes, indexGzipBytes, totalOutputBytes, bucketCount } =
    result.metrics;
  console.log(
    `Static output verified: ${result.publishedPromptCount} Prompts, ${bucketCount} bucket(s), baseURL="${result.baseURL}", clientJsGzip=${(clientJsGzipBytes / 1024).toFixed(2)} kB, indexGzip=${(indexGzipBytes / 1024).toFixed(2)} kB, totalOutput=${(totalOutputBytes / 1024).toFixed(2)} kB.`,
  );
}
