import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = process.cwd();

describe("Repository guardrails", () => {
  it("enforces pnpm as the single package manager lockfile", () => {
    expect(existsSync(path.join(REPO_ROOT, "pnpm-lock.yaml"))).toBe(true);
    expect(existsSync(path.join(REPO_ROOT, "package-lock.json"))).toBe(false);
    expect(existsSync(path.join(REPO_ROOT, "yarn.lock"))).toBe(false);
  });

  it("has no unresolved placeholder in pnpm-workspace.yaml", async () => {
    const workspaceYaml = await readFile(
      path.join(REPO_ROOT, "pnpm-workspace.yaml"),
      "utf8",
    );
    expect(workspaceYaml).not.toContain("set this to true or false");
  });

  it("keeps shared search synonyms and field scanner definitions inside core/", async () => {
    const forbiddenDuplicates = [
      path.join(REPO_ROOT, "src/domain/search.ts"),
      path.join(REPO_ROOT, "src/domain/fields.ts"),
      path.join(REPO_ROOT, "web/app/application/catalog-engine.ts"),
      path.join(REPO_ROOT, "web/app/utils/fields.ts"),
    ];

    for (const filePath of forbiddenDuplicates) {
      const content = await readFile(filePath, "utf8");
      expect(content).not.toContain("const SEMANTIC_SYNONYM_CLUSTERS");
      expect(content).not.toContain("const STICKY_FIELD_PATTERN");
    }
  });
});
