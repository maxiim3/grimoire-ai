import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TEXT_EXTENSIONS = new Set([".html", ".json", ".sql", ".txt"]);

export function normalizeBaseUrl(rawBaseUrl = "") {
  const trimmed = String(rawBaseUrl ?? "").trim();
  if (trimmed.length === 0) {
    return "/";
  }

  const collapsed = trimmed.replace(/\/+/g, "/");
  const stripped = collapsed.replace(/^\/+|\/+$/g, "");
  if (stripped.length === 0) {
    return "/";
  }

  return `/${stripped}/`;
}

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

export function verifyStaticOutput({
  outputDir,
  promptsDir,
  baseURL: rawBaseUrl = "/",
}) {
  const errors = [];
  const baseURL = normalizeBaseUrl(rawBaseUrl);

  if (!existsSync(outputDir)) {
    return {
      ok: false,
      errors: [`Static output directory does not exist: ${outputDir}`],
      publishedPromptCount: 0,
      baseURL,
    };
  }

  const publishedIds = readdirSync(promptsDir)
    .filter((name) => name.toLowerCase().endsWith(".md"))
    .filter((name) => !name.startsWith("_"))
    .map((name) => name.replace(/\.md$/i, ""))
    .sort((a, b) => a.localeCompare(b, "en"));

  for (const requiredFile of ["index.html", "404.html", ".nojekyll"]) {
    const fullPath = join(outputDir, requiredFile);
    if (!existsSync(fullPath)) {
      errors.push(`Missing required static file: ${requiredFile}`);
    }
  }

  for (const id of publishedIds) {
    const relPage = join("prompts", id, "index.html");
    const fullPath = join(outputDir, relPage);
    if (!existsSync(fullPath)) {
      errors.push(`Missing generated Prompt detail page: ${relPage}`);
    }
  }

  const allFiles = collectFilesRecursive(outputDir);
  for (const filePath of allFiles) {
    if (!TEXT_EXTENSIONS.has(extname(filePath).toLowerCase())) {
      continue;
    }
    const content = readFileSync(filePath, "utf8");
    if (content.includes("_template")) {
      errors.push(
        `Unexpected "_template" reference found in ${relative(outputDir, filePath)}`,
      );
    }
  }

  if (baseURL !== "/") {
    const pagesToCheck = ["index.html", "404.html"];
    if (publishedIds.length > 0) {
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
  };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === currentFile) {
  const webDir = resolve(currentFile, "../..");
  const outputDir = resolve(webDir, ".output/public");
  const promptsDir = resolve(webDir, "../assets/prompts");
  const baseURL = process.env.NUXT_APP_BASE_URL ?? "/";

  const result = verifyStaticOutput({ outputDir, promptsDir, baseURL });
  if (!result.ok) {
    console.error("Static output verification failed:");
    for (const error of result.errors) {
      console.error(`  - ${error}`);
    }
    process.exit(1);
  }

  console.log(
    `Static output verified: ${result.publishedPromptCount} Prompts, baseURL="${result.baseURL}".`,
  );
}
