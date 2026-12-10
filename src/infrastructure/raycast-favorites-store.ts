import { LocalStorage } from "@raycast/api";
import { FavoritesStore } from "../application/favorites-store";

const FAVORITES_STORAGE_KEY = "grimoire.favorites.v1";

export class RaycastFavoritesStore implements FavoritesStore {
  async load(): Promise<readonly string[]> {
    const raw = await LocalStorage.getItem<string>(FAVORITES_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed.filter((item): item is string => typeof item === "string");
    } catch {
      return [];
    }
  }

  async save(favoriteIds: readonly string[]): Promise<void> {
    await LocalStorage.setItem(
      FAVORITES_STORAGE_KEY,
      JSON.stringify([...favoriteIds]),
    );
  }
}
