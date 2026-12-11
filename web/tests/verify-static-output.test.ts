import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyStaticOutput } from "../scripts/verify-static-output.mjs";

const tempDirs: string[] = [];

function createFixture(options?: {
  baseURL?: string;
  includeNojekyll?: boolean;
  include404?: boolean;
  includeIndex?: boolean;
  includeManifest?: boolean;
  missingPromptPage?: boolean;
  leakTemplateInHtml?: boolean;
  leakTemplateInJson?: boolean;
  omitBaseUrlInDetail?: boolean;
  includeWasmFile?: boolean;
  includeSqliteFile?: boolean;
  externalCdnInHtml?: string;
  externalCdnInCss?: string;
  leakRawContentInIndex?: boolean;
  missingBucketFile?: boolean;
  clientJsContent?: string;
  extraIndexPadding?: string;
}) {
  const root = mkdtempSync(join(tmpdir(), "grimoire-verify-"));
  tempDirs.push(root);

  const promptsDir = join(root, "prompts");
  const outputDir = join(root, "public");
  mkdirSync(promptsDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  writeFileSync(join(promptsDir, "alpha.md"), "---\ntitle: Alpha\n---\nBody A");
  writeFileSync(join(promptsDir, "beta.md"), "---\ntitle: Beta\n---\nBody B");
  writeFileSync(
    join(promptsDir, "_template.md"),
    "---\ntitle: Template\n---\nBody T",
  );
  writeFileSync(join(promptsDir, "config.json"), "{}");

  const prefix = options?.baseURL ?? "/";

  if (options?.includeIndex !== false) {
    const cdnTag = options?.externalCdnInHtml
      ? `<link rel="stylesheet" href="${options.externalCdnInHtml}">`
      : "";
    writeFileSync(
      join(outputDir, "index.html"),
      `<!doctype html><html><head><link rel="stylesheet" href="${prefix}_nuxt/entry.css">${cdnTag}</head><body><a href="${prefix}prompts/alpha">Alpha</a>${options?.leakTemplateInHtml ? "<span>_template</span>" : ""}</body></html>`,
    );
  }

  if (options?.include404 !== false) {
    writeFileSync(
      join(outputDir, "404.html"),
      `<!doctype html><html><head><script src="${prefix}_nuxt/entry.js"></script></head><body>404</body></html>`,
    );
  }

  if (options?.includeNojekyll !== false) {
    writeFileSync(join(outputDir, ".nojekyll"), "");
  }

  mkdirSync(join(outputDir, "_nuxt"), { recursive: true });
  writeFileSync(
    join(outputDir, "_nuxt", "entry.js"),
    options?.clientJsContent ?? "console.log('grimoire');",
  );
  writeFileSync(
    join(outputDir, "_nuxt", "entry.css"),
    options?.externalCdnInCss
      ? `@import url("${options.externalCdnInCss}");`
      : "body { color: #111; }",
  );

  if (options?.includeWasmFile) {
    writeFileSync(join(outputDir, "_nuxt", "sqlite3.wasm"), "wasm-bytes");
  }
  if (options?.includeSqliteFile) {
    writeFileSync(join(outputDir, "_nuxt", "sqlite-worker.js"), "// sqlite");
  }

  mkdirSync(join(outputDir, "prompts", "alpha"), { recursive: true });
  writeFileSync(
    join(outputDir, "prompts", "alpha", "index.html"),
    `<!doctype html><html><head><link rel="stylesheet" href="${options?.omitBaseUrlInDetail ? "/_nuxt/entry.css" : `${prefix}_nuxt/entry.css`}"></head><body>Alpha</body></html>`,
  );

  if (!options?.missingPromptPage) {
    mkdirSync(join(outputDir, "prompts", "beta"), { recursive: true });
    writeFileSync(
      join(outputDir, "prompts", "beta", "index.html"),
      `<!doctype html><html><head><link rel="stylesheet" href="${prefix}_nuxt/entry.css"></head><body>Beta</body></html>`,
    );
  }

  const buildId = "abc123def456";
  const indexFile = "catalog-index.111111111111.json";
  const bucketFile = "chunks/bucket-0.222222222222.json";

  if (options?.includeManifest !== false) {
    writeFileSync(
      join(outputDir, "catalog-manifest.json"),
      JSON.stringify({
        schemaVersion: 1,
        buildId,
        promptCount: 2,
        indexFile,
        bucketCount: 1,
        buckets: [{ bucketId: 0, file: bucketFile, count: 2 }],
      }),
    );

    const alphaSummary: Record<string, unknown> = {
      id: "alpha",
      title: "Alpha",
      categoryIdx: 0,
      usageNote: options?.extraIndexPadding
        ? `Note A ${options.extraIndexPadding}`
        : "Note A",
      tagIdxs: [],
      contextTags: options?.leakTemplateInJson ? ["_template"] : [],
      fields: [],
      bucketId: 0,
      searchText: "alpha note a",
    };
    if (options?.leakRawContentInIndex) {
      alphaSummary.rawContent = "Body A";
    }

    writeFileSync(
      join(outputDir, indexFile),
      JSON.stringify({
        schemaVersion: 1,
        buildId,
        categories: [{ id: "decouverte", label: "Découverte", order: 1 }],
        tags: [],
        prompts: [
          alphaSummary,
          {
            id: "beta",
            title: "Beta",
            categoryIdx: 0,
            usageNote: "Note B",
            tagIdxs: [],
            contextTags: [],
            fields: [],
            bucketId: 0,
            searchText: "beta note b",
          },
        ],
      }),
    );

    if (!options?.missingBucketFile) {
      mkdirSync(join(outputDir, "chunks"), { recursive: true });
      writeFileSync(
        join(outputDir, bucketFile),
        JSON.stringify({
          schemaVersion: 1,
          buildId,
          bucketId: 0,
          documents: [
            {
              id: "alpha",
              rawContent: "Body A",
              previewText: "Body A",
              isTruncated: false,
            },
            {
              id: "beta",
              rawContent: "Body B",
              previewText: "Body B",
              isTruncated: false,
            },
          ],
        }),
      );
    }
  }

  return { promptsDir, outputDir };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("verifyStaticOutput", () => {
  it("passes when all published prompts, catalog artifacts, budgets, root files, and baseURL prefixes are valid", () => {
    const { promptsDir, outputDir } = createFixture({
      baseURL: "/grimoire-ai/",
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/grimoire-ai/",
    });

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.publishedPromptCount).toBe(2);
    expect(result.baseURL).toBe("/grimoire-ai/");
    expect(result.metrics.clientJsGzipBytes).toBeGreaterThan(0);
    expect(result.metrics.indexGzipBytes).toBeGreaterThan(0);
    expect(result.metrics.bucketCount).toBe(1);
  });

  it("fails when a published prompt page is missing", () => {
    const { promptsDir, outputDir } = createFixture({
      missingPromptPage: true,
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/",
    });

    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.includes("prompts/beta/index.html")),
    ).toBe(true);
  });

  it("fails when index.html, 404.html, .nojekyll, or catalog-manifest.json is missing", () => {
    const { promptsDir, outputDir } = createFixture({
      includeIndex: false,
      include404: false,
      includeNojekyll: false,
      includeManifest: false,
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("index.html"))).toBe(true);
    expect(result.errors.some((e) => e.includes("404.html"))).toBe(true);
    expect(result.errors.some((e) => e.includes(".nojekyll"))).toBe(true);
    expect(
      result.errors.some((e) => e.includes("catalog-manifest.json")),
    ).toBe(true);
  });

  it("fails when sqlite or wasm files are present in output", () => {
    const wasmFixture = createFixture({ includeWasmFile: true });
    const wasmResult = verifyStaticOutput({
      outputDir: wasmFixture.outputDir,
      promptsDir: wasmFixture.promptsDir,
      baseURL: "/",
    });
    expect(wasmResult.ok).toBe(false);
    expect(wasmResult.errors.some((e) => /sqlite|wasm/i.test(e))).toBe(true);

    const sqliteFixture = createFixture({ includeSqliteFile: true });
    const sqliteResult = verifyStaticOutput({
      outputDir: sqliteFixture.outputDir,
      promptsDir: sqliteFixture.promptsDir,
      baseURL: "/",
    });
    expect(sqliteResult.ok).toBe(false);
    expect(sqliteResult.errors.some((e) => /sqlite|wasm/i.test(e))).toBe(true);
  });

  it("fails when external CDN URLs (fonts.googleapis.com, api.iconify.design) appear in output", () => {
    const fontsFixture = createFixture({
      externalCdnInHtml: "https://fonts.googleapis.com/css2?family=Inter",
    });
    const fontsResult = verifyStaticOutput({
      outputDir: fontsFixture.outputDir,
      promptsDir: fontsFixture.promptsDir,
      baseURL: "/",
    });
    expect(fontsResult.ok).toBe(false);
    expect(
      fontsResult.errors.some((e) => e.includes("fonts.googleapis.com")),
    ).toBe(true);

    const iconifyFixture = createFixture({
      externalCdnInCss: "https://api.iconify.design/lucide.json",
    });
    const iconifyResult = verifyStaticOutput({
      outputDir: iconifyFixture.outputDir,
      promptsDir: iconifyFixture.promptsDir,
      baseURL: "/",
    });
    expect(iconifyResult.ok).toBe(false);
    expect(
      iconifyResult.errors.some((e) => e.includes("api.iconify.design")),
    ).toBe(true);
  });

  it("fails when rawContent leaks into catalog-index or when a bucket file is missing", () => {
    const rawLeak = createFixture({ leakRawContentInIndex: true });
    const rawLeakResult = verifyStaticOutput({
      outputDir: rawLeak.outputDir,
      promptsDir: rawLeak.promptsDir,
      baseURL: "/",
    });
    expect(rawLeakResult.ok).toBe(false);
    expect(rawLeakResult.errors.some((e) => e.includes("rawContent"))).toBe(
      true,
    );

    const missingBucket = createFixture({ missingBucketFile: true });
    const missingBucketResult = verifyStaticOutput({
      outputDir: missingBucket.outputDir,
      promptsDir: missingBucket.promptsDir,
      baseURL: "/",
    });
    expect(missingBucketResult.ok).toBe(false);
    expect(
      missingBucketResult.errors.some((e) => e.includes("chunks/bucket-0")),
    ).toBe(true);
  });

  it("fails when client JS gzip or index gzip exceeds weight budgets", () => {
    const jsFixture = createFixture({
      clientJsContent: "const x = '" + "abcdef0123456789".repeat(50) + "';",
    });
    const jsResult = verifyStaticOutput({
      outputDir: jsFixture.outputDir,
      promptsDir: jsFixture.promptsDir,
      baseURL: "/",
      maxClientJsGzipBytes: 10,
    });
    expect(jsResult.ok).toBe(false);
    expect(
      jsResult.errors.some((e) => e.includes("Client JS gzip budget")),
    ).toBe(true);

    const indexFixture = createFixture();
    const indexResult = verifyStaticOutput({
      outputDir: indexFixture.outputDir,
      promptsDir: indexFixture.promptsDir,
      baseURL: "/",
      maxIndexGzipBytes: 10,
    });
    expect(indexResult.ok).toBe(false);
    expect(
      indexResult.errors.some((e) => e.includes("Catalog index gzip budget")),
    ).toBe(true);
  });

  it("fails when _template appears in generated HTML or catalog JSON", () => {
    const htmlLeak = createFixture({ leakTemplateInHtml: true });
    const htmlResult = verifyStaticOutput({
      outputDir: htmlLeak.outputDir,
      promptsDir: htmlLeak.promptsDir,
      baseURL: "/",
    });
    expect(htmlResult.ok).toBe(false);
    expect(htmlResult.errors.some((e) => e.includes("_template"))).toBe(true);

    const jsonLeak = createFixture({ leakTemplateInJson: true });
    const jsonResult = verifyStaticOutput({
      outputDir: jsonLeak.outputDir,
      promptsDir: jsonLeak.promptsDir,
      baseURL: "/",
    });
    expect(jsonResult.ok).toBe(false);
    expect(jsonResult.errors.some((e) => e.includes("_template"))).toBe(true);
  });

  it("fails when baseURL !== '/' and a generated HTML page lacks the normalized baseURL prefix", () => {
    const { promptsDir, outputDir } = createFixture({
      baseURL: "/grimoire-ai/",
      omitBaseUrlInDetail: true,
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "grimoire-ai",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("/grimoire-ai/"))).toBe(true);
  });
});
