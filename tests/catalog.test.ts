import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../src/application/load-catalog";
import { searchCatalogPrompts } from "../src/application/search-prompts";
import { CatalogValidationError } from "../src/domain/catalog";
import {
  partitionPromptsByFavorites,
  toggleFavoriteId,
} from "../src/domain/favorites";
import { extractPromptFields } from "../src/domain/fields";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";

const VALID_CONFIG = {
  categories: [
    { id: "investigation", label: "Investiguer", order: 1 },
    { id: "relecture", label: "Relire", order: 2 },
  ],
  tags: [
    { id: "essentiel", label: "Essentiel" },
    { id: "sans-modif", label: "Sans modif" },
    { id: "session-neuve", label: "Session neuve" },
  ],
};

const tempDirs: string[] = [];

async function createTempCatalogDir(
  config: unknown,
  files: Record<string, string>,
): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "grimoire-catalog-"));
  tempDirs.push(dir);

  if (config !== undefined) {
    const configContent =
      typeof config === "string" ? config : JSON.stringify(config, null, 2);
    await writeFile(path.join(dir, "config.json"), configContent, "utf8");
  }

  for (const [filename, content] of Object.entries(files)) {
    await writeFile(path.join(dir, filename), content, "utf8");
  }

  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("Catalog loading", () => {
  it("loads valid prompts and config, derives stable id from filename slug, and ignores underscore-prefixed templates", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
keyword: "::debug"
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Bug reproductible avec stack trace."
tags:
  - "essentiel"
  - "sans-modif"
---
Analyse le bug sans modifier aucun fichier.
`,
      "_template.md": `---
keyword: "::exemple"
title: "Template ignoré"
category: "inconnue"
usageNote: ""
---
Ceci est un fichier modèle.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));

    expect(catalog.config.categories).toEqual([
      { id: "investigation", label: "Investiguer", order: 1 },
      { id: "relecture", label: "Relire", order: 2 },
    ]);
    expect(catalog.config.tags).toEqual([
      { id: "essentiel", label: "Essentiel" },
      { id: "sans-modif", label: "Sans modif" },
      { id: "session-neuve", label: "Session neuve" },
    ]);
    expect(catalog.prompts).toEqual([
      {
        id: "diagnostic-bug",
        keyword: "::debug",
        title: "Diagnostic de bug",
        category: "investigation",
        usageNote: "Bug reproductible avec stack trace.",
        tags: ["essentiel", "sans-modif"],
        content: "Analyse le bug sans modifier aucun fichier.",
      },
    ]);
  });

  it("keeps the prompt id stable based on filename slug even when keyword changes", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "mon-prompt-stable.md": `---
keyword: "::nouveau-mot-cle"
title: "Prompt stable"
category: "investigation"
usageNote: "Test de stabilité d'identifiant."
---
Contenu du prompt.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    expect(catalog.prompts[0]?.id).toBe("mon-prompt-stable");
    expect(catalog.prompts[0]?.keyword).toBe("::nouveau-mot-cle");
  });

  it("rejects missing or malformed YAML frontmatter", async () => {
    const dirMissing = await createTempCatalogDir(VALID_CONFIG, {
      "sans-frontmatter.md": "Juste du texte sans frontmatter.",
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dirMissing)),
    ).rejects.toThrow(CatalogValidationError);

    const dirMalformed = await createTempCatalogDir(VALID_CONFIG, {
      "yaml-casse.md": `---
keyword: "::debug"
title: [non fermé
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dirMalformed)),
    ).rejects.toThrow(CatalogValidationError);
  });

  it("rejects duplicate keywords across prompts (case-insensitive)", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "premier.md": `---
keyword: "::debug"
title: "Premier"
category: "investigation"
usageNote: "Premier usage."
---
Contenu 1.
`,
      "second.md": `---
keyword: "::DEBUG"
title: "Second"
category: "relecture"
usageNote: "Second usage."
---
Contenu 2.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dir)),
    ).rejects.toThrow(/Keyword dupliqué/);
  });

  it("rejects an unknown category absent from config.json", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "cat-inconnue.md": `---
keyword: "::inconnu"
title: "Catégorie inconnue"
category: "inexistante"
usageNote: "Usage."
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dir)),
    ).rejects.toThrow(/Category inconnue/);
  });

  it("rejects a tag outside the closed set defined in config.json", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "tag-inconnu.md": `---
keyword: "::tag"
title: "Tag inconnu"
category: "investigation"
usageNote: "Usage."
tags:
  - "interdit"
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dir)),
    ).rejects.toThrow(/Tag inconnu/);
  });

  it("rejects an empty usageNote", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "usage-vide.md": `---
keyword: "::vide"
title: "Note vide"
category: "investigation"
usageNote: "   "
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dir)),
    ).rejects.toThrow(/usageNote/);
  });
});

describe("Catalog search", () => {
  it("filters prompts by title, keyword, usageNote, content, and tags (case and accent insensitive)", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
keyword: "::debug"
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Erreur avec stack trace."
tags:
  - "essentiel"
  - "sans-modif"
---
Analyse le problème sans modifier de fichier.
`,
      "revue-code.md": `---
keyword: "::revue"
title: "Revue critique du diff"
category: "relecture"
usageNote: "Vérification avant PR."
tags:
  - "session-neuve"
---
Signale les régressions et cas limites.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));

    expect(searchCatalogPrompts(catalog, "").map((p) => p.id)).toEqual([
      "diagnostic-bug",
      "revue-code",
    ]);
    expect(searchCatalogPrompts(catalog, "::debug").map((p) => p.id)).toEqual([
      "diagnostic-bug",
    ]);
    expect(searchCatalogPrompts(catalog, "critique").map((p) => p.id)).toEqual([
      "revue-code",
    ]);
    expect(
      searchCatalogPrompts(catalog, "verification").map((p) => p.id),
    ).toEqual(["revue-code"]);
    expect(
      searchCatalogPrompts(catalog, "stack trace").map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    expect(
      searchCatalogPrompts(catalog, "regressions").map((p) => p.id),
    ).toEqual(["revue-code"]);
    expect(
      searchCatalogPrompts(catalog, "sans-modif").map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    expect(
      searchCatalogPrompts(catalog, "introuvable").map((p) => p.id),
    ).toEqual([]);
  });

  it("filters prompts by category, by tag, and combines filter with text search including tags", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
keyword: "::debug"
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Erreur avec stack trace."
tags:
  - "essentiel"
  - "sans-modif"
---
Analyse le problème sans modifier de fichier.
`,
      "hypotheses-bug.md": `---
keyword: "::hypo"
title: "Hypothèses de cause racine"
category: "investigation"
usageNote: "Lister les pistes possibles."
tags:
  - "session-neuve"
---
Propose trois hypothèses classées par probabilité.
`,
      "revue-code.md": `---
keyword: "::revue"
title: "Revue critique du diff"
category: "relecture"
usageNote: "Vérification avant PR."
tags:
  - "essentiel"
  - "sans-modif"
---
Signale les régressions et cas limites.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));

    // Category filter alone
    expect(
      searchCatalogPrompts(catalog, { categoryId: "investigation" }).map(
        (p) => p.id,
      ),
    ).toEqual(["diagnostic-bug", "hypotheses-bug"]);

    // Tag filter alone
    expect(
      searchCatalogPrompts(catalog, { tagId: "essentiel" }).map((p) => p.id),
    ).toEqual(["diagnostic-bug", "revue-code"]);

    // Category + text search matching a Tag (Category x Tag crossing)
    expect(
      searchCatalogPrompts(catalog, {
        categoryId: "investigation",
        query: "sans-modif",
      }).map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);

    // Tag + text search matching Keyword/title
    expect(
      searchCatalogPrompts(catalog, {
        tagId: "essentiel",
        query: "::revue",
      }).map((p) => p.id),
    ).toEqual(["revue-code"]);

    // Combined Category + Tag + query
    expect(
      searchCatalogPrompts(catalog, {
        categoryId: "investigation",
        tagId: "session-neuve",
        query: "hypotheses",
      }).map((p) => p.id),
    ).toEqual(["hypotheses-bug"]);

    // Empty criteria returns all prompts
    expect(searchCatalogPrompts(catalog, {}).map((p) => p.id)).toEqual([
      "diagnostic-bug",
      "hypotheses-bug",
      "revue-code",
    ]);
  });
});

describe("Favorites", () => {
  it("pins favorites without duplicating them in the main list, preserves order, ignores stale ids, and toggles cleanly", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "alpha.md": `---
keyword: "::alpha"
title: "Alpha"
category: "investigation"
usageNote: "Premier prompt."
---
Contenu alpha.
`,
      "beta.md": `---
keyword: "::beta"
title: "Beta"
category: "relecture"
usageNote: "Deuxième prompt."
---
Contenu beta.
`,
      "gamma.md": `---
keyword: "::gamma"
title: "Gamma"
category: "relecture"
usageNote: "Troisième prompt."
---
Contenu gamma.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));

    const initialFavorites = toggleFavoriteId([], "gamma");
    expect(initialFavorites).toEqual(["gamma"]);

    const withTwoFavorites = toggleFavoriteId(initialFavorites, "alpha");
    expect(withTwoFavorites).toEqual(["gamma", "alpha"]);

    // Partitioning preserves the input prompt order (e.g. frecency order) and ignores unknown IDs
    const partitioned = partitionPromptsByFavorites(catalog.prompts, [
      ...withTwoFavorites,
      "prompt-supprime",
    ]);
    expect(partitioned.favorites.map((p) => p.id)).toEqual(["alpha", "gamma"]);
    expect(partitioned.others.map((p) => p.id)).toEqual(["beta"]);

    // Toggling an existing favorite removes it
    const afterRemoval = toggleFavoriteId(withTwoFavorites, "gamma");
    expect(afterRemoval).toEqual(["alpha"]);
  });
});

describe("Prompt fields extraction", () => {
  it("extracts unique named {{field}} tokens in order of appearance and returns empty list when none exist", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "avec-champs.md": `---
keyword: "::champs"
title: "Avec champs"
category: "investigation"
usageNote: "Prompt paramétré."
---
Analyse {{fichier}} pour corriger {{erreur}} sans casser {{fichier}} ni {{ cas_limite }}.
`,
      "sans-champ.md": `---
keyword: "::direct"
title: "Sans champ"
category: "relecture"
usageNote: "Collage direct."
---
Relis le diff et signale les régressions.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const withFields = catalog.prompts.find((p) => p.id === "avec-champs");
    const withoutFields = catalog.prompts.find((p) => p.id === "sans-champ");

    expect(withFields).toBeDefined();
    expect(withoutFields).toBeDefined();
    expect(extractPromptFields(withFields!.content)).toEqual([
      "fichier",
      "erreur",
      "cas_limite",
    ]);
    expect(extractPromptFields(withoutFields!.content)).toEqual([]);
  });
});

describe("Embedded repository catalog", () => {
  it("loads and validates the real embedded assets/prompts catalog without errors", async () => {
    const embeddedDir = path.resolve(process.cwd(), "assets/prompts");
    const catalog = await loadCatalog(new FilesystemCatalogSource(embeddedDir));

    expect(catalog.config.categories).toHaveLength(8);
    expect(catalog.config.tags.map((t) => t.id)).toEqual([
      "essentiel",
      "sans-modif",
      "session-neuve",
    ]);
    expect(catalog.prompts.length).toBeGreaterThanOrEqual(2);
  });
});
