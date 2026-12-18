import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { searchSkills } from "../../core/skills";
import { shouldServeSkillSnapshot } from "../shared/skill-snapshot";
import {
  isSkillsLinkVisible,
  loadSkillSnapshot,
  parseSkillSnapshot,
} from "../app/utils/skill-snapshot";

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

const SKILL = {
  name: "jq",
  description: "Filtrer du JSON.",
  modelDescription: "Filtrer du JSON.",
  modelDescriptionTruncated: false,
  modelDescriptionLength: 16,
  triggers: ["Use when trop de JSON"],
  triggerSource: "description",
  mode: "automatic",
  agents: ["claude-code", "antigravity"],
  disabledFor: [],
  origins: ["claude-user"],
  divergent: false,
  copies: [],
  path: "/x/jq/SKILL.md",
  markdown: "---\nname: jq\n---\n",
};
const SNAPSHOT = JSON.stringify({
  version: 1,
  generatedAt: "2026-12-18T00:00:00.000Z",
  skills: [SKILL],
  stats: {},
  warnings: [],
});

function response(
  status: number,
  body: string,
  contentType = "application/json",
) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => contentType },
    text: async () => body,
  };
}

describe("skills snapshot loading", () => {
  it("shows an empty state when the snapshot is absent (404)", async () => {
    const state = await loadSkillSnapshot(
      async () => response(404, "Not found"),
      "/",
    );
    expect(state).toEqual({ status: "absent" });
  });

  it("treats an SPA HTML fallback or a network error as absent", async () => {
    expect(
      await loadSkillSnapshot(
        async () => response(200, "<html>", "text/html"),
        "/",
      ),
    ).toEqual({ status: "absent" });
    expect(
      await loadSkillSnapshot(async () => {
        throw new Error("offline");
      }, "/"),
    ).toEqual({ status: "absent" });
  });

  it("loads a valid snapshot from the base URL", async () => {
    let requested = "";
    const state = await loadSkillSnapshot(async (url) => {
      requested = url;
      return response(200, SNAPSHOT);
    }, "/");
    expect(requested).toBe("/skills-snapshot.json");
    expect(state.status).toBe("ready");
    if (state.status === "ready") {
      expect(searchSkills(state.snapshot.skills, "json")).toHaveLength(1);
    }
  });

  it("rejects malformed snapshots", () => {
    expect(parseSkillSnapshot('{"version":2,"skills":[]}').status).toBe(
      "invalid",
    );
    expect(
      parseSkillSnapshot('{"version":1,"skills":[{"name":1}]}').status,
    ).toBe("invalid");
  });
});

describe("shouldServeSkillSnapshot", () => {
  function snapshotDir(withFile: boolean): string {
    const dir = mkdtempSync(join(tmpdir(), "grimoire-snap-"));
    tempDirs.push(dir);
    mkdirSync(dir, { recursive: true });
    if (withFile) writeFileSync(join(dir, "skills-snapshot.json"), SNAPSHOT);
    return dir;
  }

  it("serves the snapshot only for a local root build when the file exists", () => {
    expect(
      shouldServeSkillSnapshot({
        snapshotDir: snapshotDir(true),
        baseURL: "/",
        env: {},
      }),
    ).toBe(true);
    expect(
      shouldServeSkillSnapshot({
        snapshotDir: snapshotDir(false),
        baseURL: "/",
        env: {},
      }),
    ).toBe(false);
  });

  it("never serves it for the GitHub Pages build", () => {
    const dir = snapshotDir(true);
    expect(
      shouldServeSkillSnapshot({
        snapshotDir: dir,
        baseURL: "/grimoire-ai/",
        env: {},
      }),
    ).toBe(false);
    expect(
      shouldServeSkillSnapshot({
        snapshotDir: dir,
        baseURL: "/",
        env: { CI: "true" },
      }),
    ).toBe(false);
    expect(
      shouldServeSkillSnapshot({
        snapshotDir: dir,
        baseURL: "/",
        env: { GITHUB_ACTIONS: "true" },
      }),
    ).toBe(false);
  });
});

describe("isSkillsLinkVisible", () => {
  it("shows the home link only when the build embeds the snapshot", () => {
    expect(isSkillsLinkVisible({ skillsSnapshotAvailable: true })).toBe(true);
    expect(isSkillsLinkVisible({ skillsSnapshotAvailable: false })).toBe(false);
    expect(isSkillsLinkVisible({})).toBe(false);
  });
});
