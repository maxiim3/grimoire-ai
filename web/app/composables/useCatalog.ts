import { computed, toValue, type MaybeRefOrGetter } from "vue";
import {
  CatalogEngine,
  createCatalogEngine,
  DEFAULT_PAGE_LIMIT,
  type PromptDetailView,
  type QueryCriteria,
  type QueryPage,
} from "~/application/catalog-engine";
import { createStaticArtifactStore } from "~/infrastructure/artifact-store";
import { normalizeBaseUrl } from "~/utils/base-url";

let clientEngineInstance: CatalogEngine | null = null;

export function useCatalogEngine(): CatalogEngine {
  const config = useRuntimeConfig();
  const baseURL = normalizeBaseUrl(config.app.baseURL);

  if (import.meta.server) {
    const catalogDir =
      typeof config.catalogDir === "string" ? config.catalogDir : undefined;
    const store = createStaticArtifactStore({
      baseURL,
      readLocalFile: catalogDir
        ? async (cleanPath: string) => {
            const [{ readFile }, { join }] = await Promise.all([
              import("node:fs/promises"),
              import("node:path"),
            ]);
            return readFile(join(catalogDir, cleanPath), "utf8");
          }
        : undefined,
    });
    return createCatalogEngine({ store });
  }

  if (!clientEngineInstance) {
    const store = createStaticArtifactStore({ baseURL });
    clientEngineInstance = createCatalogEngine({ store });
  }

  return clientEngineInstance;
}

export function useCatalog(initialCriteria?: QueryCriteria) {
  const engine = useCatalogEngine();
  return useAsyncData<QueryPage>("grimoire-catalog-index", () =>
    engine.query({
      limit: DEFAULT_PAGE_LIMIT,
      ...initialCriteria,
    }),
  );
}

export function usePromptDetail(id: MaybeRefOrGetter<string>) {
  const engine = useCatalogEngine();
  const key = computed(() => `grimoire-prompt-${toValue(id)}`);

  return useAsyncData<PromptDetailView | null>(
    key,
    () => engine.getPrompt(toValue(id)),
    {
      watch: [() => toValue(id)],
    },
  );
}
