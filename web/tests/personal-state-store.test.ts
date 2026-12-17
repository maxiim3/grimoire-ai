import { describe, expect, it } from "vitest";
import {
  createPersonalStateStore,
  FAVORITES_STORAGE_KEY,
  FRECENCY_STORAGE_KEY,
  type StorageLike,
} from "../app/infrastructure/personal-state-store";

function createFakeStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string): string | null {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

describe("personal-state-store", () => {
  it("persists and reloads favorites and frecency synchronously via storage", () => {
    const storage = createFakeStorage();
    const store = createPersonalStateStore({ storage });

    expect(store.loadFavorites()).toEqual([]);
    expect(store.loadFrecency()).toEqual({});

    store.saveFavorites(["prompt-a", "orphan-id"]);
    store.saveFrecency({
      "prompt-a": { count: 3, lastUsedAt: 1_700_000_000_000 },
      "orphan-id": { count: 1, lastUsedAt: 1_699_000_000_000 },
    });

    const reloaded = createPersonalStateStore({ storage });
    expect(reloaded.loadFavorites()).toEqual(["prompt-a", "orphan-id"]);
    expect(reloaded.loadFrecency()).toEqual({
      "prompt-a": { count: 3, lastUsedAt: 1_700_000_000_000 },
      "orphan-id": { count: 1, lastUsedAt: 1_699_000_000_000 },
    });

    reloaded.clearFrecency();
    expect(reloaded.loadFrecency()).toEqual({});
    expect(storage.data.has(FRECENCY_STORAGE_KEY)).toBe(false);
  });

  it("falls back silently to in-memory storage when storage is null (SSR) or throws (private mode / quota)", () => {
    // 1. Unavailable storage (SSR)
    const ssrStore = createPersonalStateStore({ storage: null });
    ssrStore.saveFavorites(["prompt-ssr"]);
    ssrStore.saveFrecency({ "prompt-ssr": { count: 2, lastUsedAt: 1000 } });
    expect(ssrStore.loadFavorites()).toEqual(["prompt-ssr"]);
    expect(ssrStore.loadFrecency()).toEqual({
      "prompt-ssr": { count: 2, lastUsedAt: 1000 },
    });
    ssrStore.clearFrecency();
    expect(ssrStore.loadFrecency()).toEqual({});

    // 2. Throwing storage (QuotaExceededError / SecurityError)
    const throwingStorage: StorageLike = {
      getItem() {
        throw new Error("SecurityError: access denied");
      },
      setItem() {
        throw new Error("QuotaExceededError: storage full");
      },
      removeItem() {
        throw new Error("SecurityError: access denied");
      },
    };

    const fallbackStore = createPersonalStateStore({ storage: throwingStorage });
    expect(() => fallbackStore.saveFavorites(["prompt-private"])).not.toThrow();
    expect(fallbackStore.loadFavorites()).toEqual(["prompt-private"]);

    expect(() =>
      fallbackStore.saveFrecency({ "prompt-private": { count: 4, lastUsedAt: 2000 } }),
    ).not.toThrow();
    expect(fallbackStore.loadFrecency()).toEqual({
      "prompt-private": { count: 4, lastUsedAt: 2000 },
    });

    expect(() => fallbackStore.clearFrecency()).not.toThrow();
    expect(fallbackStore.loadFrecency()).toEqual({});
  });

  it("handles corrupted JSON and invalid entries gracefully without throwing", () => {
    const storage = createFakeStorage({
      [FAVORITES_STORAGE_KEY]: "{not-valid-json",
      [FRECENCY_STORAGE_KEY]: JSON.stringify({
        valid: { count: 2, lastUsedAt: 1000 },
        badCount: { count: -1, lastUsedAt: 1000 },
        badShape: "oops",
        __proto__: { count: 9, lastUsedAt: 9999 },
      }),
    });

    const store = createPersonalStateStore({ storage });
    expect(store.loadFavorites()).toEqual([]);
    expect(store.loadFrecency()).toEqual({
      valid: { count: 2, lastUsedAt: 1000 },
    });
  });
});
