import { describe, expect, it } from "vitest";
import {
  computeFrecencyScore,
  filterKnownFavoriteIds,
  isFavoriteId,
  recordFrecencyVisit,
  resetFrecencyRanking,
  resetPromptFrecency,
  toggleFavoriteId,
  type FrecencyMap,
} from "../app/domain/favorites-frecency";

describe("favorites-frecency domain", () => {
  it("toggles a prompt ID in and out of favorites without mutating input", () => {
    const initial = ["prompt-a"];

    const added = toggleFavoriteId(initial, "prompt-b");
    expect(added).toEqual(["prompt-a", "prompt-b"]);
    expect(initial).toEqual(["prompt-a"]);
    expect(isFavoriteId(added, "prompt-b")).toBe(true);

    const removed = toggleFavoriteId(added, "prompt-a");
    expect(removed).toEqual(["prompt-b"]);
    expect(isFavoriteId(removed, "prompt-a")).toBe(false);
  });

  it("records frecency visits, scores higher for more frequent and more recent usage, and resets ranking", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = 1_700_000_000_000;

    let map: FrecencyMap = {};
    map = recordFrecencyVisit(map, "prompt-recent", now - dayMs);
    map = recordFrecencyVisit(map, "prompt-old", now - 14 * dayMs);
    map = recordFrecencyVisit(map, "prompt-frequent", now - dayMs);
    map = recordFrecencyVisit(map, "prompt-frequent", now - dayMs);

    expect(map["prompt-frequent"]).toEqual({ count: 2, lastUsedAt: now - dayMs });
    expect(computeFrecencyScore(undefined, now)).toBe(0);

    const scoreOld = computeFrecencyScore(map["prompt-old"], now);
    const scoreRecent = computeFrecencyScore(map["prompt-recent"], now);
    const scoreFrequent = computeFrecencyScore(map["prompt-frequent"], now);

    expect(scoreOld).toBeGreaterThan(0);
    expect(scoreRecent).toBeGreaterThan(scoreOld);
    expect(scoreFrequent).toBeGreaterThan(scoreRecent);

    const withoutOne = resetPromptFrecency(map, "prompt-old");
    expect(withoutOne["prompt-old"]).toBeUndefined();
    expect(withoutOne["prompt-frequent"]).toEqual(map["prompt-frequent"]);

    expect(resetFrecencyRanking()).toEqual({});
  });

  it("ignores orphan IDs at display without purging them from stored favorites or frecency", () => {
    const knownIds = new Set(["prompt-a", "prompt-b"]);
    const storedFavorites = ["prompt-a", "orphan-personal-1", "prompt-b"];
    const visibleFavorites = filterKnownFavoriteIds(storedFavorites, knownIds);

    expect(visibleFavorites).toEqual(["prompt-a", "prompt-b"]);
    expect(storedFavorites).toEqual(["prompt-a", "orphan-personal-1", "prompt-b"]);

    const afterToggle = toggleFavoriteId(storedFavorites, "prompt-a");
    expect(afterToggle).toContain("orphan-personal-1");

    const storedFrecency: FrecencyMap = {
      "orphan-personal-1": { count: 5, lastUsedAt: 1_700_000_000_000 },
    };
    const afterVisit = recordFrecencyVisit(storedFrecency, "prompt-a", 1_700_000_001_000);
    expect(afterVisit["orphan-personal-1"]).toEqual({ count: 5, lastUsedAt: 1_700_000_000_000 });
    expect(afterVisit["prompt-a"]).toEqual({ count: 1, lastUsedAt: 1_700_000_001_000 });
  });
});
