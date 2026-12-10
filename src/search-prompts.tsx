import { environment } from "@raycast/api";
import path from "node:path";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  loadFavorites,
  toggleFavoritePrompt,
} from "./application/favorites-store";
import { loadCatalog } from "./application/load-catalog";
import { Catalog } from "./domain/catalog";
import { FilesystemCatalogSource } from "./infrastructure/filesystem-catalog-source";
import { RaycastFavoritesStore } from "./infrastructure/raycast-favorites-store";
import { PromptListView } from "./ui/PromptListView";

export default function SearchPromptsCommand() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<readonly string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const favoritesStore = useMemo(() => new RaycastFavoritesStore(), []);
  const favoriteIdsRef = useRef<readonly string[]>([]);

  useEffect(() => {
    let isCancelled = false;

    async function load() {
      try {
        const promptsDir = path.join(environment.assetsPath, "prompts");
        const [loadedCatalog, loadedFavorites] = await Promise.all([
          loadCatalog(new FilesystemCatalogSource(promptsDir)),
          loadFavorites(favoritesStore),
        ]);
        if (!isCancelled) {
          setCatalog(loadedCatalog);
          favoriteIdsRef.current = loadedFavorites;
          setFavoriteIds(loadedFavorites);
          setErrorMessage(null);
        }
      } catch (error) {
        if (!isCancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error),
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => {
      isCancelled = true;
    };
  }, [favoritesStore]);

  const handleToggleFavorite = useCallback(
    async (promptId: string) => {
      const next = await toggleFavoritePrompt(
        favoritesStore,
        favoriteIdsRef.current,
        promptId,
      );
      favoriteIdsRef.current = next;
      setFavoriteIds(next);
    },
    [favoritesStore],
  );

  return (
    <PromptListView
      catalog={catalog}
      isLoading={isLoading}
      errorMessage={errorMessage}
      favoriteIds={favoriteIds}
      onToggleFavorite={handleToggleFavorite}
    />
  );
}
