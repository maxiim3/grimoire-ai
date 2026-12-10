import { Catalog } from "../domain/catalog";
import { buildRaycastSnippets, RaycastSnippet } from "../domain/raycast-export";

export interface RaycastSnippetsExportResult {
  readonly snippets: readonly RaycastSnippet[];
  readonly json: string;
  readonly convertedFieldsCount: number;
}

export function exportRaycastSnippets(
  catalog: Catalog,
): RaycastSnippetsExportResult {
  const { snippets, convertedFieldsCount } = buildRaycastSnippets(catalog);
  const json = `${JSON.stringify(snippets, null, 2)}\n`;

  return {
    snippets,
    json,
    convertedFieldsCount,
  };
}
