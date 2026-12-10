import { toggleFavoriteId } from "../domain/favorites";

export interface FavoritesStore {
  load(): Promise<readonly string[]>;
  save(favoriteIds: readonly string[]): Promise<void>;
}

export async function loadFavorites(
  store: FavoritesStore,
): Promise<readonly string[]> {
  return store.load();
}

export async function toggleFavoritePrompt(
  store: FavoritesStore,
  currentFavoriteIds: readonly string[],
  promptId: string,
): Promise<readonly string[]> {
  const nextFavoriteIds = toggleFavoriteId(currentFavoriteIds, promptId);
  await store.save(nextFavoriteIds);
  return nextFavoriteIds;
}
