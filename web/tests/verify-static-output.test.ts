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
  missingPromptPage?: boolean;
  leakTemplateInHtml?: boolean;
  leakTemplateInDump?: boolean;
  omitBaseUrlInDetail?: boolean;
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
    writeFileSync(
      join(outputDir, "index.html"),
      `<!doctype html><html><head><link rel="stylesheet" href="${prefix}_nuxt/entry.css"></head><body><a href="${prefix}prompts/alpha">Alpha</a>${options?.leakTemplateInHtml ? "<span>_template</span>" : ""}</body></html>`,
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

  mkdirSync(join(outputDir, "__nuxt_content", "prompts"), { recursive: true });
  writeFileSync(
    join(outputDir, "__nuxt_content", "prompts", "sql_dump.txt"),
    options?.leakTemplateInDump
      ? 'INSERT INTO prompts VALUES ("_template");'
      : 'INSERT INTO prompts VALUES ("alpha");',
  );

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
  it("passes when all published prompts, root files, and baseURL prefixes are valid", () => {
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

  it("fails when index.html, 404.html, or .nojekyll is missing", () => {
    const { promptsDir, outputDir } = createFixture({
      includeIndex: false,
      include404: false,
      includeNojekyll: false,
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
  });

  it("fails when _template appears in generated HTML or content dump files", () => {
    const htmlLeak = createFixture({ leakTemplateInHtml: true });
    const htmlResult = verifyStaticOutput({
      outputDir: htmlLeak.outputDir,
      promptsDir: htmlLeak.promptsDir,
      baseURL: "/",
    });
    expect(htmlResult.ok).toBe(false);
    expect(htmlResult.errors.some((e) => e.includes("_template"))).toBe(true);

    const dumpLeak = createFixture({ leakTemplateInDump: true });
    const dumpResult = verifyStaticOutput({
      outputDir: dumpLeak.outputDir,
      promptsDir: dumpLeak.promptsDir,
      baseURL: "/",
    });
    expect(dumpResult.ok).toBe(false);
    expect(dumpResult.errors.some((e) => e.includes("_template"))).toBe(true);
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
