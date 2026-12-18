import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SKILL_DESCRIPTION_MODEL_LIMIT, searchSkills } from "../core/skills";
import { loadSkillInventory } from "../src/application/load-skill-inventory";
import {
  buildModelDescription,
  buildSkillInventory,
  deriveSkillTriggers,
  ParsedSkillCopy,
} from "../src/domain/skill-inventory";
import { FilesystemSkillSource } from "../src/infrastructure/filesystem-skill-source";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function createHome(): string {
  const home = mkdtempSync(path.join(tmpdir(), "grimoire-skills-"));
  tempDirs.push(home);
  return home;
}

function write(filePath: string, content: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function skillMd(
  name: string,
  description: string,
  extra: Record<string, string> = {},
  body = "Corps du skill.",
): string {
  const lines = [
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    ...Object.entries(extra).map(([key, value]) => `${key}: ${value}`),
  ];
  return `---\n${lines.join("\n")}\n---\n\n${body}\n`;
}

function copy(
  overrides: Partial<ParsedSkillCopy> & Pick<ParsedSkillCopy, "path">,
): ParsedSkillCopy {
  return {
    origin: "claude-user",
    agent: "claude-code",
    dirName: "demo",
    name: "demo",
    description: "Demo skill. Use when testing.",
    rawContent: "same",
    ...overrides,
  };
}

/**
 * Machine factice : un skill user partagé avec Antigravity via skills.json,
 * des skills synchronisés, un plugin activé, un plugin désactivé,
 * un plugin synchronisé et des skills propres Antigravity.
 */
function createFakeMachine(): string {
  const home = createHome();
  const claude = path.join(home, ".claude");
  const gemini = path.join(home, ".gemini", "config");

  write(
    path.join(claude, "skills", "jq", "SKILL.md"),
    skillMd("jq", "Filtrer du JSON. Use when une CLI produit trop de JSON."),
  );
  write(
    path.join(claude, "skills", "catch-up", "SKILL.md"),
    skillMd(
      "catch-up",
      "Trigger this if the user says 'catch up' or 'catch me up'.",
    ),
  );
  write(
    path.join(claude, "skills", "manual-only", "SKILL.md"),
    skillMd("manual-only", "Fait une chose précise.", {
      "disable-model-invocation": "true",
    }),
  );

  const bucket = path.join(claude, "skills", "synced", "bucket-1");
  write(path.join(bucket, "manifest.json"), "{}");
  write(
    path.join(bucket, "pdf", "SKILL.md"),
    skillMd("pdf", "Lire et produire des PDF."),
  );
  write(
    path.join(bucket, "deep-research", "SKILL.md"),
    skillMd("deep-research", "Recherche approfondie.", {
      when_to_use:
        '"Quand il faut croiser plusieurs sources. Mot-clé : \\"enquête\\"."',
    }),
  );
  write(
    path.join(bucket, ".staging", "x", "SKILL.md"),
    skillMd("x", "ignored"),
  );

  write(
    path.join(claude, "settings.json"),
    JSON.stringify({
      enabledPlugins: {
        "ast-grep@market": true,
        "off-plugin@market": false,
        "gitlab@synced": false,
        "ghost@synced": true,
        "missing@market": true,
      },
      skillOverrides: { pdf: "off", "ast-grep:outline": "off" },
    }),
  );
  const astGrepPath = path.join(claude, "plugins", "cache", "ast-grep");
  const offPath = path.join(claude, "plugins", "cache", "off-plugin");
  write(
    path.join(claude, "plugins", "installed_plugins.json"),
    JSON.stringify({
      version: 2,
      plugins: {
        "ast-grep@market": [
          { scope: "local", projectPath: "/p", installPath: "/nope" },
          { scope: "user", installPath: astGrepPath },
        ],
        "off-plugin@market": [{ scope: "user", installPath: offPath }],
      },
    }),
  );
  write(
    path.join(astGrepPath, "skills", "ast-grep", "SKILL.md"),
    skillMd(
      "ast-grep",
      "Recherche structurelle. Use when chercher des motifs AST.",
    ),
  );
  write(
    path.join(astGrepPath, "skills", "outline", "SKILL.md"),
    skillMd("outline", "Carte des symboles. Use when explorer un dépôt."),
  );
  write(
    path.join(offPath, "skills", "hidden", "SKILL.md"),
    skillMd("hidden", "Ne doit pas apparaître."),
  );

  const syncedPlugins = path.join(claude, "plugins", "synced", "bucket-2");
  write(
    path.join(syncedPlugins, "mr-medias", ".claude-plugin", "plugin.json"),
    JSON.stringify({ name: "mr-medias" }),
  );
  write(
    path.join(syncedPlugins, "mr-medias", "skills", "mr-medias", "SKILL.md"),
    skillMd(
      "mr-medias",
      "Range les médias. À utiliser dès que l'utilisateur demande de « partager des visus ».",
    ),
  );
  write(
    path.join(syncedPlugins, "uuid-1", ".claude-plugin", "plugin.json"),
    JSON.stringify({ name: "gitlab" }),
  );
  write(
    path.join(syncedPlugins, "uuid-1", "skills", "gitlab", "SKILL.md"),
    skillMd("gitlab", "Désactivé."),
  );

  write(
    path.join(gemini, "skills.json"),
    JSON.stringify({ entries: [{ path: "~/.claude/skills" }] }),
  );
  // Même contenu que le plugin Claude : partagé, non divergent.
  write(
    path.join(gemini, "skills", "ast-grep", "SKILL.md"),
    skillMd(
      "ast-grep",
      "Recherche structurelle. Use when chercher des motifs AST.",
    ),
  );
  // Contenu différent : divergent.
  write(
    path.join(gemini, "skills", "outline", "SKILL.md"),
    skillMd("outline", "Carte des symboles, version Antigravity."),
  );
  write(
    path.join(gemini, "skills", "visual-report", "SKILL.md"),
    skillMd(
      "visual-report",
      "Protocole HTML. À charger pour communiquer un rapport.",
    ),
  );

  return home;
}

describe("deriveSkillTriggers", () => {
  it("prefers when_to_use over the description", () => {
    const result = deriveSkillTriggers(
      "Use when ignored.",
      "Quand l'utilisateur dit 'go'. Avant une release.",
    );
    expect(result.source).toBe("when_to_use");
    expect(result.triggers).toEqual([
      "Quand l'utilisateur dit 'go'",
      "Avant une release",
      "go",
    ]);
  });

  it("extracts the Use when clause and quoted keywords from the description", () => {
    const result = deriveSkillTriggers(
      "Lancer des workers hc. Use when déléguer à un worker, ou sur /hc. Ne sert pas pour une lecture.",
      undefined,
    );
    expect(result.source).toBe("description");
    expect(result.triggers).toEqual([
      "Use when déléguer à un worker, ou sur /hc",
    ]);
  });

  it("handles Trigger phrasing and French guillemets", () => {
    expect(
      deriveSkillTriggers(
        "Trigger this if the user says 'catch up'.",
        undefined,
      ).triggers,
    ).toEqual(["Trigger this if the user says 'catch up'", "catch up"]);
    expect(
      deriveSkillTriggers(
        "Range des médias. À utiliser dès que l'utilisateur demande « partager des visus ».",
        undefined,
      ).triggers,
    ).toEqual([
      "À utiliser dès que l'utilisateur demande « partager des visus »",
      "partager des visus",
    ]);
  });

  it("falls back to the first sentence when no clause says when to use it", () => {
    expect(
      deriveSkillTriggers(
        "Lire et produire des PDF. Fusionner, découper, remplir.",
        undefined,
      ),
    ).toEqual({
      triggers: ["Lire et produire des PDF"],
      source: "first-sentence",
    });
  });

  it("keeps the first sentence ahead of lone quoted keywords (docs case)", () => {
    const result = deriveSkillTriggers(
      "Docs partagés et commentés. Appelle `guide` en premier.",
      undefined,
    );
    expect(result.source).toBe("first-sentence");
    expect(result.triggers).toEqual(["Docs partagés et commentés", "guide"]);
  });

  it("caps a very long first sentence", () => {
    const result = deriveSkillTriggers(`${"mot ".repeat(80)}fin.`, undefined);
    expect(Array.from(result.triggers[0] ?? "")).toHaveLength(160);
    expect(result.triggers[0]?.endsWith("…")).toBe(true);
  });

  it("reports none only without any description", () => {
    expect(deriveSkillTriggers(undefined, undefined)).toEqual({
      triggers: [],
      source: "none",
    });
    expect(deriveSkillTriggers("  ", undefined).source).toBe("none");
  });
});

describe("buildModelDescription", () => {
  it("keeps short descriptions intact", () => {
    expect(buildModelDescription("Court.", undefined)).toEqual({
      text: "Court.",
      truncated: false,
      length: 6,
    });
  });

  it("cuts description + when_to_use at 1536 characters and flags it", () => {
    const result = buildModelDescription("a".repeat(1500), "b".repeat(100));
    expect(result.truncated).toBe(true);
    expect(result.length).toBe(1601);
    expect(result.text).toHaveLength(SKILL_DESCRIPTION_MODEL_LIMIT);
    expect(result.text.endsWith("b".repeat(35))).toBe(true);
  });
});

describe("buildSkillInventory", () => {
  it("merges identical copies seen by two agents into one shared entry", () => {
    const inventory = buildSkillInventory([
      copy({ path: "/a/demo/SKILL.md" }),
      copy({ path: "/a/demo/SKILL.md", agent: "antigravity" }),
    ]);
    expect(inventory.skills).toHaveLength(1);
    const [skill] = inventory.skills;
    expect(skill?.agents).toEqual(["claude-code", "antigravity"]);
    expect(skill?.divergent).toBe(false);
    expect(inventory.stats.sharedByAllAgents).toBe(1);
  });

  it("flags a single divergent entry when copies of the same name differ", () => {
    const inventory = buildSkillInventory([
      copy({
        path: "/g/demo/SKILL.md",
        origin: "antigravity",
        agent: "antigravity",
        rawContent: "v2",
      }),
      copy({ path: "/c/demo/SKILL.md", rawContent: "v1" }),
    ]);
    expect(inventory.skills).toHaveLength(1);
    expect(inventory.skills[0]?.divergent).toBe(true);
    expect(inventory.skills[0]?.path).toBe("/c/demo/SKILL.md");
    expect(inventory.stats.divergentCount).toBe(1);
  });

  it("ignores CRLF-only differences", () => {
    const inventory = buildSkillInventory([
      copy({ path: "/c/SKILL.md", rawContent: "a\nb\n" }),
      copy({ path: "/g/SKILL.md", agent: "antigravity", rawContent: "a\r\nb" }),
    ]);
    expect(inventory.skills[0]?.divergent).toBe(false);
  });

  it("falls back to the directory name when frontmatter has no name", () => {
    const inventory = buildSkillInventory([
      copy({ path: "/c/x/SKILL.md", name: undefined, dirName: "x" }),
    ]);
    expect(inventory.skills[0]?.name).toBe("x");
  });

  it("applies skillOverrides off to Claude Code only", () => {
    const inventory = buildSkillInventory(
      [
        copy({ path: "/c/solo/SKILL.md", name: "solo" }),
        copy({ path: "/c/shared/SKILL.md", name: "shared" }),
        copy({
          path: "/c/shared/SKILL.md",
          name: "shared",
          agent: "antigravity",
        }),
      ],
      { solo: "off", shared: "off" },
    );
    const solo = inventory.skills.find((skill) => skill.name === "solo");
    const shared = inventory.skills.find((skill) => skill.name === "shared");
    expect(solo?.mode).toBe("disabled");
    expect(shared?.mode).toBe("automatic");
    expect(shared?.disabledFor).toEqual(["claude-code"]);
  });

  it("marks disable-model-invocation skills as manual", () => {
    const inventory = buildSkillInventory([
      copy({ path: "/c/m/SKILL.md", disableModelInvocation: true }),
    ]);
    expect(inventory.skills[0]?.mode).toBe("manual");
  });
});

describe("FilesystemSkillSource on a fake machine", () => {
  it("reads every source, dedups and reports stats", async () => {
    const home = createFakeMachine();
    const inventory = await loadSkillInventory(
      new FilesystemSkillSource({ homeDir: home }),
    );
    const byName = new Map(
      inventory.skills.map((skill) => [skill.name, skill]),
    );

    expect([...byName.keys()]).toEqual([
      "ast-grep",
      "catch-up",
      "deep-research",
      "jq",
      "manual-only",
      "mr-medias",
      "outline",
      "pdf",
      "visual-report",
    ]);

    expect(byName.get("jq")?.agents).toEqual(["claude-code", "antigravity"]);
    expect(byName.get("jq")?.origins).toEqual(["claude-user"]);
    expect(byName.get("ast-grep")?.agents).toEqual([
      "claude-code",
      "antigravity",
    ]);
    expect(byName.get("ast-grep")?.divergent).toBe(false);
    expect(byName.get("ast-grep")?.copies[0]?.invocationName).toBe(
      "ast-grep:ast-grep",
    );
    expect(byName.get("outline")?.divergent).toBe(true);
    expect(byName.get("outline")?.disabledFor).toEqual(["claude-code"]);
    expect(byName.get("outline")?.mode).toBe("automatic");
    expect(byName.get("pdf")?.mode).toBe("disabled");
    expect(byName.get("pdf")?.agents).toEqual(["claude-code"]);
    expect(byName.get("manual-only")?.mode).toBe("manual");
    expect(byName.get("deep-research")?.triggerSource).toBe("when_to_use");
    expect(byName.get("mr-medias")?.triggers).toContain("partager des visus");
    expect(byName.get("visual-report")?.agents).toEqual(["antigravity"]);
    expect(byName.has("hidden")).toBe(false);
    expect(byName.has("gitlab")).toBe(false);
    expect(byName.has("x")).toBe(false);

    expect(inventory.stats.copiesBySource).toEqual({
      "claude-user/claude-code": 3,
      "claude-user/antigravity": 3,
      "claude-synced/claude-code": 2,
      "claude-plugin/claude-code": 3,
      "antigravity/antigravity": 3,
    });
    expect(inventory.stats.uniqueCount).toBe(9);
    expect(inventory.stats.sharedByAllAgents).toBe(5);
    expect(inventory.stats.divergentCount).toBe(1);
    expect(inventory.stats.withoutTriggers).toBe(2);
    expect(byName.get("pdf")?.triggerSource).toBe("first-sentence");
    expect(byName.get("pdf")?.triggers).toEqual(["Lire et produire des PDF"]);
    expect(inventory.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("missing@market"),
        expect.stringContaining("ghost@synced"),
      ]),
    );
  });

  it("returns an empty inventory on a machine without any agent", async () => {
    const inventory = await loadSkillInventory(
      new FilesystemSkillSource({ homeDir: createHome() }),
    );
    expect(inventory.skills).toEqual([]);
    expect(inventory.stats.uniqueCount).toBe(0);
  });
});

describe("searchSkills", () => {
  it("searches names, triggers and agent labels via core/", async () => {
    const inventory = await loadSkillInventory(
      new FilesystemSkillSource({ homeDir: createFakeMachine() }),
    );
    expect(searchSkills(inventory.skills, "visus").map((s) => s.name)).toEqual([
      "mr-medias",
    ]);
    expect(
      searchSkills(inventory.skills, "antigravity").length,
    ).toBeGreaterThan(0);
    expect(searchSkills(inventory.skills, "")).toBe(inventory.skills);
  });
});
