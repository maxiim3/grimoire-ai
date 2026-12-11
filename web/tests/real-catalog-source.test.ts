import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildCatalog,
  extractRawMarkdownBody,
  getCopyPayload,
  type RawCatalogConfig,
  type RawPromptRecord,
} from "../app/utils/catalog";

const PROMPTS_DIR = fileURLToPath(
  new URL("../../assets/prompts", import.meta.url),
);

function parseSimpleFrontmatterMetadata(raw: string): {
  title: string;
  category: string;
  usageNote: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const block = match?.[1] ?? "";
  const readField = (key: string): string => {
    const lineMatch = block.match(
      new RegExp(`^${key}:\\s*"?([^"\\n]+)"?`, "m"),
    );
    return lineMatch?.[1]?.trim() ?? "";
  };
  return {
    title: readField("title"),
    category: readField("category"),
    usageNote: readField("usageNote"),
  };
}

describe("real ../assets/prompts source", () => {
  it("loads all published Prompts from ../assets/prompts, excludes _template.md, and preserves exact raw Markdown for copy", () => {
    const config = JSON.parse(
      readFileSync(resolve(PROMPTS_DIR, "config.json"), "utf8"),
    ) as RawCatalogConfig;

    const mdFiles = readdirSync(PROMPTS_DIR)
      .filter((name) => name.endsWith(".md"))
      .sort();

    expect(mdFiles).toContain("_template.md");

    const rawRecords: RawPromptRecord[] = mdFiles.map((fileName) => {
      const rawFile = readFileSync(resolve(PROMPTS_DIR, fileName), "utf8");
      const meta = parseSimpleFrontmatterMetadata(rawFile);
      return {
        stem: fileName.replace(/\.md$/, ""),
        title: meta.title,
        category: meta.category,
        usageNote: meta.usageNote,
        tags: [],
        contextTags: [],
        rawbody: rawFile,
      };
    });

    const catalog = buildCatalog(rawRecords, config);
    const publishedFiles = mdFiles.filter((name) => !name.startsWith("_"));

    expect(catalog.prompts).toHaveLength(publishedFiles.length);
    expect(catalog.prompts.some((p) => p.id === "_template")).toBe(false);
    expect(catalog.categories).toHaveLength(11);
    expect(catalog.tags).toHaveLength(3);

    for (const prompt of catalog.prompts) {
      expect(prompt.rawContent.length).toBeGreaterThan(0);
      expect(prompt.rawContent.startsWith("---\n")).toBe(false);
    }

    const longPrompt = catalog.prompts.find(
      (p) => p.id === "format-de-lecture-des-plans",
    );
    expect(longPrompt).toBeDefined();
    expect(longPrompt!.isTruncated).toBe(true);

    const diskRaw = readFileSync(
      resolve(PROMPTS_DIR, "format-de-lecture-des-plans.md"),
      "utf8",
    );
    expect(getCopyPayload(longPrompt!)).toBe(extractRawMarkdownBody(diskRaw));
  });
});
