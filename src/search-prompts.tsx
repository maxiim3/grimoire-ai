import { environment } from "@raycast/api";
import path from "node:path";
import { useEffect, useState } from "react";
import { loadCatalog } from "./application/load-catalog";
import { Catalog } from "./domain/catalog";
import { FilesystemCatalogSource } from "./infrastructure/filesystem-catalog-source";
import { PromptListView } from "./ui/PromptListView";

export default function SearchPromptsCommand() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    async function load() {
      try {
        const promptsDir = path.join(environment.assetsPath, "prompts");
        const loaded = await loadCatalog(
          new FilesystemCatalogSource(promptsDir),
        );
        if (!isCancelled) {
          setCatalog(loaded);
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
  }, []);

  return (
    <PromptListView
      catalog={catalog}
      isLoading={isLoading}
      errorMessage={errorMessage}
    />
  );
}
