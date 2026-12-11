import {
  buildCatalog,
  type RawCatalogConfig,
  type RawPromptRecord,
  type WebCatalog,
} from "~/utils/catalog";

export function useCatalog() {
  return useAsyncData<WebCatalog>("grimoire-catalog", async () => {
    const [rawPrompts, configDocs] = await Promise.all([
      queryCollection("prompts").all(),
      queryCollection("catalogConfig").all(),
    ]);

    const rawConfig: RawCatalogConfig = configDocs[0] ?? {
      categories: [],
      tags: [],
    };

    const records: RawPromptRecord[] = rawPrompts.map((item) => ({
      stem: item.stem,
      path: item.path,
      title: item.title,
      category: item.category,
      usageNote: item.usageNote,
      tags: item.tags,
      contextTags: item.contextTags,
      rawbody: item.rawbody,
    }));

    return buildCatalog(records, rawConfig);
  });
}
