import type { FrecencyEntry, FrecencyMap } from "../domain/favorites-frecency";

export const FAVORITES_STORAGE_KEY = "grimoire.favorites.v1";
export const FRECENCY_STORAGE_KEY = "grimoire.frecency.v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersonalStateStore {
  loadFavorites(): string[];
  saveFavorites(favoriteIds: readonly string[]): void;
  loadFrecency(): Record<string, FrecencyEntry>;
  saveFrecency(frecency: FrecencyMap): void;
  clearFrecency(): void;
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function parseFavoriteIds(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && item.length > 0 && !seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    }
    return result;
  } catch {
    return [];
  }
}

function parseFrecencyMap(raw: string): Record<string, FrecencyEntry> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, FrecencyEntry> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key) || key.length === 0) {
        continue;
      }
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        continue;
      }
      const candidate = value as Record<string, unknown>;
      const count = candidate.count;
      const lastUsedAt = candidate.lastUsedAt;
      if (
        typeof count === "number" &&
        Number.isFinite(count) &&
        count > 0 &&
        typeof lastUsedAt === "number" &&
        Number.isFinite(lastUsedAt) &&
        lastUsedAt >= 0
      ) {
        result[key] = { count, lastUsedAt };
      }
    }
    return result;
  } catch {
    return {};
  }
}

function cloneFrecency(frecency: FrecencyMap): Record<string, FrecencyEntry> {
  const copy: Record<string, FrecencyEntry> = {};
  for (const [key, entry] of Object.entries(frecency)) {
    copy[key] = { count: entry.count, lastUsedAt: entry.lastUsedAt };
  }
  return copy;
}

export function createPersonalStateStore(options?: {
  storage?: StorageLike | null;
}): PersonalStateStore {
  const storage =
    options && "storage" in options ? (options.storage ?? null) : resolveDefaultStorage();

  let memoryFavorites: string[] = [];
  let memoryFrecency: Record<string, FrecencyEntry> = {};

  return {
    loadFavorites(): string[] {
      if (!storage) {
        return [...memoryFavorites];
      }
      try {
        const raw = storage.getItem(FAVORITES_STORAGE_KEY);
        if (raw === null) {
          return [...memoryFavorites];
        }
        const parsed = parseFavoriteIds(raw);
        memoryFavorites = [...parsed];
        return parsed;
      } catch {
        return [...memoryFavorites];
      }
    },

    saveFavorites(favoriteIds: readonly string[]): void {
      memoryFavorites = [...favoriteIds];
      if (!storage) {
        return;
      }
      try {
        storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(memoryFavorites));
      } catch {
        // Silent in-memory fallback on quota exceeded or private mode restrictions
      }
    },

    loadFrecency(): Record<string, FrecencyEntry> {
      if (!storage) {
        return cloneFrecency(memoryFrecency);
      }
      try {
        const raw = storage.getItem(FRECENCY_STORAGE_KEY);
        if (raw === null) {
          return cloneFrecency(memoryFrecency);
        }
        const parsed = parseFrecencyMap(raw);
        memoryFrecency = cloneFrecency(parsed);
        return parsed;
      } catch {
        return cloneFrecency(memoryFrecency);
      }
    },

    saveFrecency(frecency: FrecencyMap): void {
      memoryFrecency = cloneFrecency(frecency);
      if (!storage) {
        return;
      }
      try {
        storage.setItem(FRECENCY_STORAGE_KEY, JSON.stringify(memoryFrecency));
      } catch {
        // Silent in-memory fallback on quota exceeded or private mode restrictions
      }
    },

    clearFrecency(): void {
      memoryFrecency = {};
      if (!storage) {
        return;
      }
      try {
        storage.removeItem(FRECENCY_STORAGE_KEY);
      } catch {
        // Silent in-memory fallback on storage errors
      }
    },
  };
}
