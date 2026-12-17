import { normalizeForSearch } from "./normalize";

/**
 * Offline FR/EN semantic synonym clusters for SDLC moments and developer intents.
 * Every term in a cluster expands to its peers during token scoring.
 */
export const SEMANTIC_SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  [
    "revoir",
    "relire",
    "relecture",
    "revue",
    "review",
    "pr",
    "pull-request",
    "diff",
    "audit",
  ],
  [
    "bug",
    "plante",
    "crash",
    "erreur",
    "casse",
    "debug",
    "diagnostic",
    "incident",
    "stack-trace",
  ],
  [
    "lent",
    "lenteur",
    "perf",
    "performance",
    "latence",
    "optimiser",
    "optimisation",
    "bundle",
    "profiling",
    "memoire",
  ],
  [
    "nettoyer",
    "refacto",
    "refactoring",
    "simplifier",
    "dette",
    "legacy",
    "restructurer",
    "elaguer",
  ],
  [
    "test",
    "tests",
    "tester",
    "tdd",
    "qa",
    "couverture",
    "edge-cases",
    "reproduction",
  ],
  [
    "plan",
    "planifier",
    "archi",
    "architecture",
    "adr",
    "design",
    "roadmap",
    "decouper",
    "etapes",
  ],
  [
    "cadrer",
    "cadrage",
    "spec",
    "specification",
    "besoin",
    "flou",
    "clarifier",
    "reformuler",
  ],
  [
    "explorer",
    "decouvrir",
    "decouverte",
    "onboarding",
    "codebase",
    "repo",
    "impact",
    "dependances",
  ],
  [
    "securite",
    "securiser",
    "auth",
    "owasp",
    "vulnerabilite",
    "faille",
    "injection",
  ],
  [
    "ci",
    "pipeline",
    "build",
    "github-actions",
    "hook",
    "hooks",
    "automatiser",
    "cron",
    "nuit",
  ],
  [
    "bloque",
    "fatigue",
    "perdu",
    "reset",
    "clear",
    "repartir",
    "compact",
    "compacter",
    "handoff",
    "passation",
    "session",
  ],
  [
    "expliquer",
    "comprendre",
    "resumer",
    "synthese",
    "tldr",
    "doc",
    "diagramme",
    "schema",
    "visuel",
    "mermaid",
  ],
];

/**
 * Precomputed bidirectional lookup from each normalized term to its semantic peers.
 */
export const SYNONYM_LOOKUP: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, Set<string>>();
  for (const cluster of SEMANTIC_SYNONYM_CLUSTERS) {
    const normalizedCluster = cluster.map(normalizeForSearch);
    for (const term of normalizedCluster) {
      let group = map.get(term);
      if (!group) {
        group = new Set<string>();
        map.set(term, group);
      }
      for (const peer of normalizedCluster) {
        if (peer !== term) {
          group.add(peer);
        }
      }
    }
  }
  return new Map([...map.entries()].map(([k, v]) => [k, [...v]]));
})();
