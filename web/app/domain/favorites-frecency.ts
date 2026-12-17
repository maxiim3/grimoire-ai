export interface FrecencyEntry {
  readonly count: number;
  readonly lastUsedAt: number;
}

export type FrecencyMap = Readonly<Record<string, FrecencyEntry>>;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const FRECENCY_HALF_LIFE_DAYS = 7;

export function isFavoriteId(
  favoriteIds: readonly string[],
  promptId: string,
): boolean {
  return favoriteIds.includes(promptId);
}

export function toggleFavoriteId(
  favoriteIds: readonly string[],
  promptId: string,
): string[] {
  if (favoriteIds.includes(promptId)) {
    return favoriteIds.filter((id) => id !== promptId);
  }
  return [...favoriteIds, promptId];
}

export function filterKnownFavoriteIds(
  favoriteIds: readonly string[],
  knownPromptIds: ReadonlySet<string>,
): string[] {
  return favoriteIds.filter((id) => knownPromptIds.has(id));
}

export function recordFrecencyVisit(
  frecency: FrecencyMap,
  promptId: string,
  now: number = Date.now(),
): Record<string, FrecencyEntry> {
  const existing = frecency[promptId];
  const nextCount = (existing?.count ?? 0) + 1;
  return {
    ...frecency,
    [promptId]: {
      count: nextCount,
      lastUsedAt: now,
    },
  };
}

export function computeFrecencyScore(
  entry: FrecencyEntry | undefined,
  now: number = Date.now(),
): number {
  if (!entry || entry.count <= 0) {
    return 0;
  }
  const ageMs = Math.max(0, now - entry.lastUsedAt);
  const ageDays = ageMs / MS_PER_DAY;
  return entry.count * Math.pow(0.5, ageDays / FRECENCY_HALF_LIFE_DAYS);
}

export function resetPromptFrecency(
  frecency: FrecencyMap,
  promptId: string,
): Record<string, FrecencyEntry> {
  const next: Record<string, FrecencyEntry> = {};
  for (const [id, entry] of Object.entries(frecency)) {
    if (id !== promptId) {
      next[id] = entry;
    }
  }
  return next;
}

export function resetFrecencyRanking(): Record<string, FrecencyEntry> {
  return {};
}
