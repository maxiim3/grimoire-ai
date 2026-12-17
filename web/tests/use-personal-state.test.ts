import { describe, expect, it } from "vitest";
import {
  createPersonalState,
} from "../app/composables/usePersonalState";
import {
  createPersonalStateStore,
  FAVORITES_STORAGE_KEY,
  FRECENCY_STORAGE_KEY,
  type StorageLike,
} from "../app/infrastructure/personal-state-store";

function createMemoryStorage(initial?: Record<string, string>): StorageLike {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe("usePersonalState — SSR safety & client-only hydration", () => {
  it("starts with deterministic empty state before hydration even when storage has data", () => {
    const storage = createMemoryStorage({
      [FAVORITES_STORAGE_KEY]: JSON.stringify(["p1"]),
      [FRECENCY_STORAGE_KEY]: JSON.stringify({
        p1: { count: 3, lastUsedAt: 1_700_000_000_000 },
      }),
    });
    const store = createPersonalStateStore({ storage });

    const state = createPersonalState({ store, isClient: true });

    expect(state.hydrated.value).toBe(false);
    expect(state.favoriteIds.value).toEqual([]);
    expect(state.frecency.value).toEqual({});
    expect(state.hasFrecency.value).toBe(false);
  });

  it("does not hydrate on SSR (isClient: false)", () => {
    const storage = createMemoryStorage({
      [FAVORITES_STORAGE_KEY]: JSON.stringify(["p1"]),
    });
    const store = createPersonalStateStore({ storage });

    const state = createPersonalState({ store, isClient: false });
    state.hydrate();

    expect(state.hydrated.value).toBe(false);
    expect(state.favoriteIds.value).toEqual([]);
  });

  it("hydrates favorites and frecency from PersonalStateStore on the client", () => {
    const storage = createMemoryStorage({
      [FAVORITES_STORAGE_KEY]: JSON.stringify(["p1", "p2"]),
      [FRECENCY_STORAGE_KEY]: JSON.stringify({
        p2: { count: 2, lastUsedAt: 1_700_000_000_000 },
      }),
    });
    const store = createPersonalStateStore({ storage });

    const state = createPersonalState({ store, isClient: true });
    state.hydrate();

    expect(state.hydrated.value).toBe(true);
    expect(state.favoriteIds.value).toEqual(["p1", "p2"]);
    expect(state.isFavorite("p1")).toBe(true);
    expect(state.isFavorite("p3")).toBe(false);
    expect(state.favoriteCount.value).toBe(2);
    expect(state.frecency.value).toEqual({
      p2: { count: 2, lastUsedAt: 1_700_000_000_000 },
    });
    expect(state.hasFrecency.value).toBe(true);
  });

  it("toggles favorites and persists to PersonalStateStore", () => {
    const storage = createMemoryStorage();
    const store = createPersonalStateStore({ storage });
    const state = createPersonalState({ store, isClient: true });
    state.hydrate();

    state.toggleFavorite("p1");
    expect(state.isFavorite("p1")).toBe(true);
    expect(store.loadFavorites()).toEqual(["p1"]);

    state.toggleFavorite("p1");
    expect(state.isFavorite("p1")).toBe(false);
    expect(store.loadFavorites()).toEqual([]);
  });

  it("records copy visits and persists frecency, then resets ranking", () => {
    const storage = createMemoryStorage();
    const store = createPersonalStateStore({ storage });
    const state = createPersonalState({ store, isClient: true });
    state.hydrate();

    const t1 = 1_700_000_000_000;
    const t2 = 1_700_000_060_000;

    state.recordCopy("p1", t1);
    expect(state.frecency.value.p1).toEqual({ count: 1, lastUsedAt: t1 });
    expect(state.hasFrecency.value).toBe(true);

    state.recordCopy("p1", t2);
    expect(state.frecency.value.p1).toEqual({ count: 2, lastUsedAt: t2 });
    expect(store.loadFrecency().p1).toEqual({ count: 2, lastUsedAt: t2 });

    state.resetRanking();
    expect(state.frecency.value).toEqual({});
    expect(state.hasFrecency.value).toBe(false);
    expect(store.loadFrecency()).toEqual({});
  });
});

import { createCatalogEngine } from "../app/application/catalog-engine";
import { serializeCatalogUrl } from "../app/domain/url-codec";
import type { ArtifactStore } from "../app/infrastructure/artifact-store";

function createMinimalStore(): ArtifactStore {
  const manifest = {
    schemaVersion: 1,
    buildId: "test-build",
    generatedAt: "2026-01-01T00:00:00Z",
    totalPrompts: 2,
    bucketSize: 10,
    bucketCount: 1,
    indexFile: "index.json",
    buckets: [{ bucketId: 0, file: "buckets/0.json", count: 2 }],
  };
  const index = {
    schemaVersion: 1,
    buildId: "test-build",
    categories: [{ id: "debug", label: "Debug", order: 1 }],
    tags: [{ id: "essentiel", label: "Essentiel" }],
    prompts: [
      {
        id: "p1",
        title: "Alpha",
        categoryIdx: 0,
        usageNote: "First prompt",
        tagIdxs: [0],
        contextTags: [],
        fields: [],
        bucketId: 0,
      },
      {
        id: "p2",
        title: "Beta",
        categoryIdx: 0,
        usageNote: "Second prompt",
        tagIdxs: [0],
        contextTags: [],
        fields: [],
        bucketId: 0,
      },
    ],
  };
  return {
    loadManifest: async () => manifest,
    loadIndex: async () => index,
    loadBucket: async () => ({
      schemaVersion: 1,
      buildId: "test-build",
      bucketId: 0,
      prompts: {},
    }),
  };
}

describe("usePersonalState + CatalogEngine integration", () => {
  it("connects favoriteIds, frecency, and local favoritesOnly (not in URL) to CatalogEngine.query", async () => {
    const storage = createMemoryStorage();
    const store = createPersonalStateStore({ storage });
    const state = createPersonalState({ store, isClient: true });
    state.hydrate();

    const engine = createCatalogEngine({ store: createMinimalStore() });
    const now = 1_700_000_000_000;

    // Default order: p1, p2
    const initial = await engine.query({
      favoriteIds: state.favoriteIds.value,
      frecency: state.frecency.value,
      favoritesOnly: false,
      now,
    });
    expect(initial.items.map((i) => i.id)).toEqual(["p1", "p2"]);

    // Copy p2 -> frecency elevates p2 above p1
    state.recordCopy("p2", now);
    const afterCopy = await engine.query({
      favoriteIds: state.favoriteIds.value,
      frecency: state.frecency.value,
      favoritesOnly: false,
      now,
    });
    expect(afterCopy.items.map((i) => i.id)).toEqual(["p2", "p1"]);

    // Reset ranking -> restores p1, p2
    state.resetRanking();
    const afterReset = await engine.query({
      favoriteIds: state.favoriteIds.value,
      frecency: state.frecency.value,
      favoritesOnly: false,
      now,
    });
    expect(afterReset.items.map((i) => i.id)).toEqual(["p1", "p2"]);

    // Toggle favorite p2 + favoritesOnly=true -> only p2 returned, URL unaffected
    state.toggleFavorite("p2");
    const onlyFavs = await engine.query({
      favoriteIds: state.favoriteIds.value,
      frecency: state.frecency.value,
      favoritesOnly: true,
      now,
    });
    expect(onlyFavs.items.map((i) => i.id)).toEqual(["p2"]);

    const serialized = serializeCatalogUrl({
      query: "",
      categoryId: null,
      tagIds: [],
    });
    expect(serialized.search).toBe("");
  });

  it("excludes orphan favorite IDs from displayed knownFavoriteCount while preserving them in storage", async () => {
    const storage = createMemoryStorage({
      [FAVORITES_STORAGE_KEY]: JSON.stringify([
        "p1",
        "orphan-deleted-prompt",
        "orphan-personal-2",
      ]),
    });
    const store = createPersonalStateStore({ storage });
    const state = createPersonalState({ store, isClient: true });
    state.hydrate();

    const engine = createCatalogEngine({ store: createMinimalStore() });
    const page = await engine.query({
      favoriteIds: state.favoriteIds.value,
      frecency: state.frecency.value,
      favoritesOnly: false,
    });

    expect(page.knownFavoriteCount).toBe(1);
    expect(state.favoriteIds.value).toEqual([
      "p1",
      "orphan-deleted-prompt",
      "orphan-personal-2",
    ]);
    expect(store.loadFavorites()).toEqual([
      "p1",
      "orphan-deleted-prompt",
      "orphan-personal-2",
    ]);
  });
});
