import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyStaticOutput } from "../scripts/verify-static-output.mjs";

const tempDirs: string[] = [];

const VALID_STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

function createFixture(options?: {
  baseURL?: string;
  includeNojekyll?: boolean;
  include200?: boolean;
  include404?: boolean;
  includeIndex?: boolean;
  includeManifest?: boolean;
  includePwaManifest?: boolean;
  includeSw?: boolean;
  includeManifestLink?: boolean;
  cspContent?: string | null;
  pwaManifestStartUrl?: string;
  pwaManifestScope?: string;
  pwaManifestIconSrc?: string;
  missingPwaIconFile?: boolean;
  swContent?: string;
  missingPromptPage?: boolean;
  leakTemplateInHtml?: boolean;
  leakTemplateInJson?: boolean;
  omitBaseUrlInDetail?: boolean;
  omitBaseUrlIn200?: boolean;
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
    const manifestLinkTag =
      options?.includeManifestLink !== false
        ? `<link rel="manifest" href="${prefix}manifest.webmanifest">`
        : "";
    const cspValue =
      options?.cspContent === undefined ? VALID_STATIC_CSP : options.cspContent;
    const cspTag =
      cspValue !== null
        ? `<meta http-equiv="Content-Security-Policy" content="${cspValue}">`
        : "";
    writeFileSync(
      join(outputDir, "index.html"),
      `<!doctype html><html><head>${cspTag}${manifestLinkTag}<link rel="stylesheet" href="${prefix}_nuxt/entry.css">${cdnTag}</head><body><a href="${prefix}prompts/alpha">Alpha</a>${options?.leakTemplateInHtml ? "<span>_template</span>" : ""}</body></html>`,
    );
  }

  if (options?.include200 !== false) {
    writeFileSync(
      join(outputDir, "200.html"),
      `<!doctype html><html><head><script src="${options?.omitBaseUrlIn200 ? "/_nuxt/entry.js" : `${prefix}_nuxt/entry.js`}"></script></head><body>SPA fallback</body></html>`,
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

  if (options?.includePwaManifest !== false) {
    mkdirSync(join(outputDir, "icons"), { recursive: true });
    if (!options?.missingPwaIconFile) {
      writeFileSync(join(outputDir, "icons", "icon-192.png"), "png-192");
    }
    writeFileSync(join(outputDir, "icons", "icon-512.png"), "png-512");
    writeFileSync(
      join(outputDir, "icons", "icon-maskable-512.png"),
      "png-maskable",
    );
    writeFileSync(
      join(outputDir, "manifest.webmanifest"),
      JSON.stringify({
        id: prefix,
        name: "Grimoire",
        short_name: "Grimoire",
        display: "standalone",
        start_url: options?.pwaManifestStartUrl ?? prefix,
        scope: options?.pwaManifestScope ?? prefix,
        theme_color: "#1d4ed8",
        background_color: "#f8f9fa",
        icons: [
          {
            src: options?.pwaManifestIconSrc ?? `${prefix}icons/icon-192.png`,
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: `${prefix}icons/icon-512.png`,
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: `${prefix}icons/icon-maskable-512.png`,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      }),
    );
  }

  if (options?.includeSw !== false) {
    writeFileSync(
      join(outputDir, "sw.js"),
      options?.swContent ??
        `self.skipWaiting();clientsClaim();precacheAndRoute([{url:"${prefix}index.html",revision:"1"},{url:"${prefix}catalog-index.111111111111.json",revision:null}]);registerRoute(/\\/chunks\\/bucket-\\d+\\.[a-f0-9]+\\.json/, new CacheFirst());`,
    );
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

  it("fails when the personal skills snapshot lands in a published (non-root) build", () => {
    const { promptsDir, outputDir } = createFixture({
      baseURL: "/grimoire-ai/",
    });
    writeFileSync(join(outputDir, "skills-snapshot.json"), "{}");

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/grimoire-ai/",
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContain(
      "Personal skills snapshot must never be published: skills-snapshot.json",
    );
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

  it("fails when index.html, 200.html, 404.html, .nojekyll, or catalog-manifest.json is missing", () => {
    const { promptsDir, outputDir } = createFixture({
      includeIndex: false,
      include200: false,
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
    expect(result.errors.some((e) => e.includes("200.html"))).toBe(true);
    expect(result.errors.some((e) => e.includes("404.html"))).toBe(true);
    expect(result.errors.some((e) => e.includes(".nojekyll"))).toBe(true);
    expect(result.errors.some((e) => e.includes("catalog-manifest.json"))).toBe(
      true,
    );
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

    const missingIn200 = createFixture({
      baseURL: "/grimoire-ai/",
      omitBaseUrlIn200: true,
    });
    const missingIn200Result = verifyStaticOutput({
      outputDir: missingIn200.outputDir,
      promptsDir: missingIn200.promptsDir,
      baseURL: "/grimoire-ai/",
    });
    expect(missingIn200Result.ok).toBe(false);
    expect(missingIn200Result.errors.some((e) => e.includes("200.html"))).toBe(
      true,
    );
  });

  it("fails when manifest.webmanifest or sw.js is missing", () => {
    const { promptsDir, outputDir } = createFixture({
      includePwaManifest: false,
      includeSw: false,
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/",
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes("manifest.webmanifest"))).toBe(
      true,
    );
    expect(result.errors.some((e) => e.includes("sw.js"))).toBe(true);
  });

  it("fails when manifest.webmanifest has wrong start_url/scope, unprefixed icon src, or missing icon file", () => {
    const badScope = createFixture({
      baseURL: "/grimoire-ai/",
      pwaManifestStartUrl: "/",
      pwaManifestScope: "/",
      pwaManifestIconSrc: "/icons/icon-192.png",
    });
    const badScopeResult = verifyStaticOutput({
      outputDir: badScope.outputDir,
      promptsDir: badScope.promptsDir,
      baseURL: "/grimoire-ai/",
    });
    expect(badScopeResult.ok).toBe(false);
    expect(badScopeResult.errors.some((e) => e.includes("start_url"))).toBe(
      true,
    );
    expect(badScopeResult.errors.some((e) => e.includes("scope"))).toBe(true);
    expect(badScopeResult.errors.some((e) => e.includes("icon-192.png"))).toBe(
      true,
    );

    const missingIcon = createFixture({
      baseURL: "/grimoire-ai/",
      missingPwaIconFile: true,
    });
    const missingIconResult = verifyStaticOutput({
      outputDir: missingIcon.outputDir,
      promptsDir: missingIcon.promptsDir,
      baseURL: "/grimoire-ai/",
    });
    expect(missingIconResult.ok).toBe(false);
    expect(
      missingIconResult.errors.some((e) => e.includes("icon-192.png")),
    ).toBe(true);
  });

  it("fails when index.html does not link manifest.webmanifest with baseURL", () => {
    const { promptsDir, outputDir } = createFixture({
      baseURL: "/grimoire-ai/",
      includeManifestLink: false,
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/grimoire-ai/",
    });

    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) =>
        e.includes("/grimoire-ai/manifest.webmanifest"),
      ),
    ).toBe(true);
  });

  it("fails when sw.js precaches chunks/bucket- or omits non-root baseURL", () => {
    const precacheBucket = createFixture({
      baseURL: "/",
      swContent: `precacheAndRoute([{url:"/index.html",revision:"1"},{url:"chunks/bucket-0.222222222222.json",revision:null}]);`,
    });
    const precacheBucketResult = verifyStaticOutput({
      outputDir: precacheBucket.outputDir,
      promptsDir: precacheBucket.promptsDir,
      baseURL: "/",
    });
    expect(precacheBucketResult.ok).toBe(false);
    expect(
      precacheBucketResult.errors.some((e) => e.includes("chunks/bucket-")),
    ).toBe(true);

    const missingBase = createFixture({
      baseURL: "/grimoire-ai/",
      swContent: `precacheAndRoute([{url:"/index.html",revision:"1"}]);`,
    });
    const missingBaseResult = verifyStaticOutput({
      outputDir: missingBase.outputDir,
      promptsDir: missingBase.promptsDir,
      baseURL: "/grimoire-ai/",
    });
    expect(missingBaseResult.ok).toBe(false);
    expect(missingBaseResult.errors.some((e) => e.includes("sw.js"))).toBe(
      true,
    );
  });

  it("fails when index.html is missing the static Content-Security-Policy meta tag", () => {
    const { promptsDir, outputDir } = createFixture({
      cspContent: null,
    });

    const result = verifyStaticOutput({
      outputDir,
      promptsDir,
      baseURL: "/",
    });

    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.includes("Content-Security-Policy")),
    ).toBe(true);
  });

  it("fails when Content-Security-Policy contains unsafe-eval, frame-ancestors, or disallowed origins", () => {
    const unsafeEval = createFixture({
      cspContent: `${VALID_STATIC_CSP}; script-src 'self' 'unsafe-eval'`,
    });
    const unsafeEvalResult = verifyStaticOutput({
      outputDir: unsafeEval.outputDir,
      promptsDir: unsafeEval.promptsDir,
      baseURL: "/",
    });
    expect(unsafeEvalResult.ok).toBe(false);
    expect(unsafeEvalResult.errors.some((e) => e.includes("unsafe-eval"))).toBe(
      true,
    );

    const externalOrigin = createFixture({
      cspContent:
        "default-src 'self'; script-src 'self' https://cdn.example.com; object-src 'none'",
    });
    const externalOriginResult = verifyStaticOutput({
      outputDir: externalOrigin.outputDir,
      promptsDir: externalOrigin.promptsDir,
      baseURL: "/",
    });
    expect(externalOriginResult.ok).toBe(false);
    expect(
      externalOriginResult.errors.some((e) =>
        e.includes("https://cdn.example.com"),
      ),
    ).toBe(true);

    const frameAncestors = createFixture({
      cspContent: `${VALID_STATIC_CSP}; frame-ancestors 'none'`,
    });
    const frameAncestorsResult = verifyStaticOutput({
      outputDir: frameAncestors.outputDir,
      promptsDir: frameAncestors.promptsDir,
      baseURL: "/",
    });
    expect(frameAncestorsResult.ok).toBe(false);
    expect(
      frameAncestorsResult.errors.some((e) => e.includes("frame-ancestors")),
    ).toBe(true);
  });
});
