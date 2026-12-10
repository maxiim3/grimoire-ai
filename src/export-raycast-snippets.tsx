import {
  Action,
  ActionPanel,
  Clipboard,
  Detail,
  environment,
  Icon,
  showToast,
  Toast,
} from "@raycast/api";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { useCallback, useEffect, useState } from "react";
import {
  exportRaycastSnippets,
  RaycastSnippetsExportResult,
} from "./application/export-raycast-snippets";
import { loadCatalog } from "./application/load-catalog";
import { FilesystemCatalogSource } from "./infrastructure/filesystem-catalog-source";

const EXPORT_FILENAME = "grimoire-raycast-snippets.json";

interface ExportState {
  readonly result: RaycastSnippetsExportResult;
  readonly outputPath: string;
}

function formatDisplayPath(filePath: string): string {
  const home = os.homedir();
  return filePath.startsWith(home)
    ? `~${filePath.slice(home.length)}`
    : filePath;
}

export default function ExportRaycastSnippetsCommand() {
  const [exportState, setExportState] = useState<ExportState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runExport = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const promptsDir = path.join(environment.assetsPath, "prompts");
      const catalog = await loadCatalog(
        new FilesystemCatalogSource(promptsDir),
      );
      const result = exportRaycastSnippets(catalog);

      const downloadsDir = path.join(os.homedir(), "Downloads");
      await mkdir(downloadsDir, { recursive: true });
      const outputPath = path.join(downloadsDir, EXPORT_FILENAME);
      await writeFile(outputPath, result.json, "utf8");
      await Clipboard.copy(result.json);

      setExportState({ result, outputPath });
      await showToast({
        style: Toast.Style.Success,
        title: "Export JSON prêt",
        message: `${result.snippets.length} prompts enregistrés dans ${formatDisplayPath(outputPath)}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(message);
      await showToast({
        style: Toast.Style.Failure,
        title: "Échec de l'export JSON",
        message,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void runExport();
  }, [runExport]);

  if (errorMessage) {
    return (
      <Detail
        isLoading={isLoading}
        markdown={`# Erreur lors de l'export\n\n\`\`\`\n${errorMessage}\n\`\`\``}
        actions={
          <ActionPanel>
            <Action
              title="Réessayer L'export"
              icon={Icon.ArrowClockwise}
              onAction={runExport}
            />
          </ActionPanel>
        }
      />
    );
  }

  if (!exportState) {
    return (
      <Detail
        isLoading={isLoading}
        markdown="# Export du catalogue Grimoire…\n\nGénération du fichier JSON compatible avec les Snippets natifs Raycast."
      />
    );
  }

  const { result, outputPath } = exportState;
  const displayPath = formatDisplayPath(outputPath);

  const markdown = [
    "# Export Snippets Raycast terminé",
    "",
    `**${result.snippets.length} Prompts** ont été exportés (dont **${result.convertedFieldsCount} Fields** \`{{name}}\` convertis en \`{argument name="name"}\`).`,
    "",
    `- **Fichier enregistré** : \`${displayPath}\``,
    "- **Presse-papier** : le JSON complet a également été copié.",
    "",
    "## Comment importer dans Raycast",
    "",
    "1. Ouvre Raycast et lance la commande **Import Snippets**.",
    `2. Sélectionne le fichier \`${EXPORT_FILENAME}\` dans \`~/Downloads\`.`,
    "3. Confirme l'import : chaque Prompt devient un Snippet natif accessible via son **Keyword** (ex. `::debug`) avec ses arguments dynamiques Raycast.",
  ].join("\n");

  return (
    <Detail
      isLoading={isLoading}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label
            title="Prompts exportés"
            text={String(result.snippets.length)}
          />
          <Detail.Metadata.Label
            title="Fields convertis"
            text={String(result.convertedFieldsCount)}
          />
          <Detail.Metadata.Separator />
          <Detail.Metadata.Label title="Fichier" text={displayPath} />
          <Detail.Metadata.Label title="Presse-papier" text="JSON copié" />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <Action.ShowInFinder
            title="Révéler Le Fichier Dans Le Finder"
            path={outputPath}
          />
          <Action.CopyToClipboard
            title="Copier Le JSON"
            content={result.json}
          />
          <Action
            title="Réexporter Le Fichier"
            icon={Icon.ArrowClockwise}
            onAction={runExport}
          />
        </ActionPanel>
      }
    />
  );
}
