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

export const NORMALIZED_SYNONYM_CLUSTERS: readonly (readonly string[])[] =
  SEMANTIC_SYNONYM_CLUSTERS.map((cluster) => cluster.map(normalizeForSearch));

/**
 * Precomputed bidirectional lookup from each normalized term to its semantic peers.
 */
export const SYNONYM_LOOKUP: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, Set<string>>();
  for (const normalizedCluster of NORMALIZED_SYNONYM_CLUSTERS) {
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

/**
 * Precomputed cluster bitmask per normalized synonym term for O(1) runtime matching.
 */
export const SYNONYM_CLUSTER_BIT_BY_TERM: ReadonlyMap<string, number> = (() => {
  const map = new Map<string, number>();
  for (let i = 0; i < NORMALIZED_SYNONYM_CLUSTERS.length; i++) {
    const bit = 1 << i;
    for (const term of NORMALIZED_SYNONYM_CLUSTERS[i]!) {
      map.set(term, (map.get(term) ?? 0) | bit);
    }
  }
  return map;
})();

/**
 * Computes the bitmask of synonym clusters matched by a word list (word-boundary aware).
 */
export function computeSynonymClusterMask(words: readonly string[]): number {
  let mask = 0;
  for (let w = 0; w < words.length; w++) {
    const word = words[w]!;
    const exactBit = SYNONYM_CLUSTER_BIT_BY_TERM.get(word);
    if (exactBit !== undefined) {
      mask |= exactBit;
    }
    if (word.length >= 4) {
      for (let c = 0; c < NORMALIZED_SYNONYM_CLUSTERS.length; c++) {
        const bit = 1 << c;
        if ((mask & bit) !== 0) {
          continue;
        }
        const cluster = NORMALIZED_SYNONYM_CLUSTERS[c]!;
        for (let t = 0; t < cluster.length; t++) {
          const term = cluster[t]!;
          if (term.length >= 4 && word.startsWith(term)) {
            mask |= bit;
            break;
          }
        }
      }
    }
  }
  return mask;
}
