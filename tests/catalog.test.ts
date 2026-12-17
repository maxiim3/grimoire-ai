import { afterEach, describe, expect, it } from "vitest";
import { loadCatalog } from "../src/application/load-catalog";
import {
  getPromptFields,
  renderPrompt,
} from "../src/application/render-prompt";
import { searchCatalogPrompts } from "../src/application/search-prompts";
import { CatalogValidationError } from "../src/domain/catalog";
import {
  partitionPromptsByFavorites,
  toggleFavoriteId,
} from "../src/domain/favorites";
import {
  findMalformedFieldTokens,
  MissingPromptFieldsError,
} from "../src/domain/fields";
import { FilesystemCatalogSource } from "../src/infrastructure/filesystem-catalog-source";
import { createTempCatalogFactory } from "./helpers/temp-catalog";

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

const { createTempCatalogDir, cleanup } =
  createTempCatalogFactory("grimoire-catalog-");

afterEach(cleanup);

describe("Catalog loading", () => {
  it("loads valid prompts without keyword, derives stable id from filename slug, parses deduplicated contextTags, and ignores underscore-prefixed templates", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Bug reproductible avec stack trace."
tags:
  - "essentiel"
  - "sans-modif"
contextTags:
  - "bug"
  - "stack-trace"
  - "bug"
---
Analyse le bug sans modifier aucun fichier.
`,
      "_template.md": `---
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
        title: "Diagnostic de bug",
        category: "investigation",
        usageNote: "Bug reproductible avec stack trace.",
        tags: ["essentiel", "sans-modif"],
        contextTags: ["bug", "stack-trace"],
        content: "Analyse le bug sans modifier aucun fichier.",
      },
    ]);
  });

  it("keeps the prompt id stable based on filename slug and defaults omitted contextTags to empty array", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "mon-prompt-stable.md": `---
title: "Nouveau titre"
category: "investigation"
usageNote: "Test de stabilité d'identifiant."
---
Contenu du prompt.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    expect(catalog.prompts[0]?.id).toBe("mon-prompt-stable");
    expect(catalog.prompts[0]?.title).toBe("Nouveau titre");
    expect(catalog.prompts[0]?.contextTags).toEqual([]);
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
title: [non fermé
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dirMalformed)),
    ).rejects.toThrow(CatalogValidationError);
  });

  it("rejects invalid contextTags (non-list or empty string entry)", async () => {
    const dirNonList = await createTempCatalogDir(VALID_CONFIG, {
      "context-invalide.md": `---
title: "Contextes invalides"
category: "investigation"
usageNote: "Usage."
contextTags: "bug"
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dirNonList)),
    ).rejects.toThrow(/contextTags/);

    const dirEmptyEntry = await createTempCatalogDir(VALID_CONFIG, {
      "context-vide.md": `---
title: "Contexte vide"
category: "investigation"
usageNote: "Usage."
contextTags:
  - "bug"
  - "   "
---
Contenu.
`,
    });

    await expect(
      loadCatalog(new FilesystemCatalogSource(dirEmptyEntry)),
    ).rejects.toThrow(/contextTags/);
  });

  it("rejects an unknown category absent from config.json", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "cat-inconnue.md": `---
title: "Catégorie inconnue"
category: "inexistante"
usageNote: "Usage."
---
Contenu.
`,
    });

    await expect(loadCatalog(new FilesystemCatalogSource(dir))).rejects.toThrow(
      /Category inconnue/,
    );
  });

  it("rejects a tag outside the closed set defined in config.json", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "tag-inconnu.md": `---
title: "Tag inconnu"
category: "investigation"
usageNote: "Usage."
tags:
  - "interdit"
---
Contenu.
`,
    });

    await expect(loadCatalog(new FilesystemCatalogSource(dir))).rejects.toThrow(
      /Tag inconnu/,
    );
  });

  it("rejects an empty usageNote", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "usage-vide.md": `---
title: "Note vide"
category: "investigation"
usageNote: "   "
---
Contenu.
`,
    });

    await expect(loadCatalog(new FilesystemCatalogSource(dir))).rejects.toThrow(
      /usageNote/,
    );
  });
});

describe("Catalog search", () => {
  it("filters prompts by title, usageNote, category label, tags, and contextTags (excluding rawContent for Web parity) with multi-word AND matching", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Erreur avec stack trace."
tags:
  - "essentiel"
  - "sans-modif"
contextTags:
  - "crash"
  - "ci-rouge"
  - "production"
---
Analyse le problème sans modifier de fichier.
`,
      "revue-code.md": `---
title: "Revue critique du diff"
category: "relecture"
usageNote: "Vérification avant PR."
tags:
  - "session-neuve"
contextTags:
  - "pull-request"
  - "securite"
  - "qualite"
---
Signale les régressions et cas limites.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));

    expect(searchCatalogPrompts(catalog, "").map((p) => p.id)).toEqual([
      "diagnostic-bug",
      "revue-code",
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
    // rawContent-only terms are excluded for strict Raycast/Web parity
    expect(
      searchCatalogPrompts(catalog, "regressions").map((p) => p.id),
    ).toEqual([]);
    expect(
      searchCatalogPrompts(catalog, "sans-modif").map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    expect(
      searchCatalogPrompts(catalog, "sans modif").map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    expect(
      searchCatalogPrompts(catalog, "session neuve").map((p) => p.id),
    ).toEqual(["revue-code"]);
    // Category label search
    expect(
      searchCatalogPrompts(catalog, "investiguer").map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    // Contextual tags search (semantic / multi-word across distinct fields)
    expect(searchCatalogPrompts(catalog, "crash").map((p) => p.id)).toEqual([
      "diagnostic-bug",
    ]);
    expect(
      searchCatalogPrompts(catalog, "ci production").map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    expect(
      searchCatalogPrompts(catalog, "pr securite").map((p) => p.id),
    ).toEqual(["revue-code"]);
    expect(
      searchCatalogPrompts(catalog, "relire pull-request").map((p) => p.id),
    ).toEqual(["revue-code"]);
    // All tokens must match (AND logic)
    expect(
      searchCatalogPrompts(catalog, "crash securite").map((p) => p.id),
    ).toEqual([]);
    expect(
      searchCatalogPrompts(catalog, "introuvable").map((p) => p.id),
    ).toEqual([]);
  });

  it("filters prompts by category, by tag, and combines filter with contextual text search", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Erreur avec stack trace."
tags:
  - "essentiel"
  - "sans-modif"
contextTags:
  - "crash"
---
Analyse le problème sans modifier de fichier.
`,
      "hypotheses-bug.md": `---
title: "Hypothèses de cause racine"
category: "investigation"
usageNote: "Lister les pistes possibles."
tags:
  - "session-neuve"
contextTags:
  - "intermittent"
---
Propose trois hypothèses classées par probabilité.
`,
      "revue-code.md": `---
title: "Revue critique du diff"
category: "relecture"
usageNote: "Vérification avant PR."
tags:
  - "essentiel"
  - "sans-modif"
contextTags:
  - "pull-request"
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

    // Category + text search matching a Tag (Category x Tag crossing, by id and by label)
    expect(
      searchCatalogPrompts(catalog, {
        categoryId: "investigation",
        query: "sans-modif",
      }).map((p) => p.id),
    ).toEqual(["diagnostic-bug"]);
    expect(
      searchCatalogPrompts(catalog, {
        categoryId: "relecture",
        query: "sans modif",
      }).map((p) => p.id),
    ).toEqual(["revue-code"]);

    // Tag + text search matching contextTag
    expect(
      searchCatalogPrompts(catalog, {
        tagId: "essentiel",
        query: "pull-request",
      }).map((p) => p.id),
    ).toEqual(["revue-code"]);

    // Combined Category + Tag + multi-word contextual query
    expect(
      searchCatalogPrompts(catalog, {
        categoryId: "investigation",
        tagId: "session-neuve",
        query: "hypotheses intermittent",
      }).map((p) => p.id),
    ).toEqual(["hypotheses-bug"]);

    // Empty criteria returns all prompts
    expect(searchCatalogPrompts(catalog, {}).map((p) => p.id)).toEqual([
      "diagnostic-bug",
      "hypotheses-bug",
      "revue-code",
    ]);
  });

  it("matches semantic synonyms (e.g. 'revoir' -> review/relecture, 'plante' -> bug/crash, 'lent' -> performance), tolerates 1-char typos, and ranks exact matches first", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "diagnostic-bug.md": `---
title: "Diagnostic de bug"
category: "investigation"
usageNote: "Erreur avec stack trace."
contextTags:
  - "crash"
  - "root-cause"
---
Analyse le problème sans modifier de fichier.
`,
      "revue-code.md": `---
title: "Revue critique du diff"
category: "relecture"
usageNote: "Vérification avant PR."
contextTags:
  - "code-review"
  - "pull-request"
  - "securite"
---
Signale les régressions et cas limites.
`,
      "perf-mesuree.md": `---
title: "Performance mesurée"
category: "investigation"
usageNote: "Optimiser une requête coûteuse."
contextTags:
  - "latence"
  - "profiling"
---
Mesure avant et après optimisation.
`,
      "mention-body.md": `---
title: "Note diverse"
category: "investigation"
usageNote: "Autre usage."
contextTags:
  - "divers"
---
Pense à revoir le texte avant envoi.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));

    // Semantic synonym expansion: "revoir" -> review / relecture / pull-request
    // Body-only prompt ("mention-body") is excluded for strict Raycast/Web parity
    const revoirIds = searchCatalogPrompts(catalog, "revoir").map((p) => p.id);
    expect(revoirIds).toContain("revue-code");
    expect(revoirIds).not.toContain("mention-body");

    // Semantic synonym expansion: "plante" -> crash / bug
    expect(searchCatalogPrompts(catalog, "plante").map((p) => p.id)).toEqual([
      "diagnostic-bug",
    ]);

    // Semantic synonym expansion: "lent" -> performance / latence
    expect(searchCatalogPrompts(catalog, "lent").map((p) => p.id)).toEqual([
      "perf-mesuree",
    ]);

    // Typo tolerance (Levenshtein distance 1 on words >= 5 chars)
    expect(searchCatalogPrompts(catalog, "diagnostc").map((p) => p.id)).toEqual(
      ["diagnostic-bug"],
    );
    expect(searchCatalogPrompts(catalog, "secuite").map((p) => p.id)).toEqual([
      "revue-code",
    ]);

    // Relevance ranking: title match ranks ahead of body-only match
    expect(searchCatalogPrompts(catalog, "revue").map((p) => p.id)[0]).toBe(
      "revue-code",
    );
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

describe("Prompt fields extraction and rendering", () => {
  it("extracts only strict {{[a-z][a-z0-9_-]*}} fields deduplicated in order of appearance and ignores invalid tokens", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "avec-champs.md": `---
keyword: "::champs"
title: "Avec champs"
category: "investigation"
usageNote: "Prompt paramétré."
---
Analyse {{fichier_1}} pour corriger {{erreur-critique}} sans casser {{fichier_1}}.
Ignorés : {{ espace }}, {{Majuscule}}, {{1digit}}, {{_underscore}}, {{-tiret}}, {{point.nom}}, {{}}, {cursor}.
Ensuite vérifie {{cas_limite}}.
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
    expect(getPromptFields(withFields!)).toEqual([
      "fichier_1",
      "erreur-critique",
      "cas_limite",
    ]);
    expect(getPromptFields(withoutFields!)).toEqual([]);
  });

  it("ignores {{field}} tokens inside Markdown fenced code blocks and inline code spans", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "avec-code.md": `---
keyword: "::code"
title: "Avec blocs de code"
category: "investigation"
usageNote: "Exemple de code contenant des doubles accolades."
---
Explique {{probleme}} en t'appuyant sur \`{{inline_ignore}}\` et \`\`{{multi_backtick_ignore}}\`\`.

\`\`\`yaml
name: "{{fenced_backtick_ignore}}"
\`\`\`

~~~ts
const tpl = "{{fenced_tilde_ignore}}";
~~~

Un backtick isolé \` ne masque pas {{apres_backtick_isole}}.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const prompt = catalog.prompts.find((p) => p.id === "avec-code");

    expect(prompt).toBeDefined();
    expect(getPromptFields(prompt!)).toEqual([
      "probleme",
      "apres_backtick_isole",
    ]);
  });

  it("replaces every occurrence of each field outside code blocks while preserving code blocks and direct prompts", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "rendu.md": `---
keyword: "::rendu"
title: "Rendu multi-occurrences"
category: "investigation"
usageNote: "Test de substitution complète."
---
Analyse {{fichier}} pour corriger {{erreur}}.
Ne modifie pas \`{{fichier}}\` dans le code inline :

\`\`\`ts
const pattern = "{{fichier}} -> {{erreur}}";
\`\`\`

Vérifie enfin {{fichier}} (coût : {{erreur}}).
`,
      "direct.md": `---
keyword: "::direct"
title: "Direct"
category: "relecture"
usageNote: "Sans champ."
---
Relis le diff tel quel.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const withFields = catalog.prompts.find((p) => p.id === "rendu")!;
    const direct = catalog.prompts.find((p) => p.id === "direct")!;

    expect(
      renderPrompt(withFields, {
        fichier: "src/app.ts",
        erreur: "$& $$ TypeError",
      }),
    ).toBe(
      `Analyse src/app.ts pour corriger $& $$ TypeError.
Ne modifie pas \`{{fichier}}\` dans le code inline :

\`\`\`ts
const pattern = "{{fichier}} -> {{erreur}}";
\`\`\`

Vérifie enfin src/app.ts (coût : $& $$ TypeError).`,
    );

    expect(renderPrompt(direct)).toBe("Relis le diff tel quel.");
  });

  it("rejects missing, empty, or whitespace-only required fields with MissingPromptFieldsError", async () => {
    const dir = await createTempCatalogDir(VALID_CONFIG, {
      "requis.md": `---
keyword: "::requis"
title: "Champs requis"
category: "investigation"
usageNote: "Validation stricte des champs."
---
Analyse {{fichier}}, reproduis {{erreur}} et vérifie {{contexte}} dans {{fichier}}.
`,
    });

    const catalog = await loadCatalog(new FilesystemCatalogSource(dir));
    const prompt = catalog.prompts.find((p) => p.id === "requis")!;

    let caughtError: unknown;
    try {
      renderPrompt(prompt, {
        fichier: "   \n\t ",
        erreur: "",
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(MissingPromptFieldsError);
    expect((caughtError as MissingPromptFieldsError).missingFields).toEqual([
      "fichier",
      "erreur",
      "contexte",
    ]);
    expect((caughtError as MissingPromptFieldsError).message).toContain(
      "{{fichier}}",
    );
    expect((caughtError as MissingPromptFieldsError).message).toContain(
      "{{erreur}}",
    );
    expect((caughtError as MissingPromptFieldsError).message).toContain(
      "{{contexte}}",
    );

    expect(() =>
      renderPrompt(prompt, {
        fichier: "src/index.ts",
        erreur: "NullPointer",
        contexte: "   ",
      }),
    ).toThrow(MissingPromptFieldsError);
  });

  it("detects malformed {{...}} tokens outside code blocks while allowing {{...}} examples inside code blocks", () => {
    const content = [
      "Analyse {{fichier_valide}} en ignorant `{{Bad Inline}}` et ``{{123}}``.",
      "",
      "```yaml",
      'example: "{{bad}}"',
      'other: "{{Bad Name}}"',
      "```",
      "",
      "~~~ts",
      'const tpl = "{{Also Bad}}";',
      "~~~",
      "",
      "Mais attrape {{Bad Name}} et {{}} hors blocs de code.",
    ].join("\n");

    expect(findMalformedFieldTokens(content)).toEqual(["{{Bad Name}}", "{{}}"]);

    const cleanWithCodeExamples = [
      "Utilise {{cible}} avec un exemple `{{Bad Inline}}` :",
      "",
      "```mustache",
      "{{Bad Block}}",
      "```",
    ].join("\n");

    expect(findMalformedFieldTokens(cleanWithCodeExamples)).toEqual([]);
  });
});
