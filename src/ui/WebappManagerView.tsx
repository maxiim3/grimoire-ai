import {
  Action,
  ActionPanel,
  Clipboard,
  Color,
  Detail,
  Icon,
  Keyboard,
  List,
  open,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import os from "node:os";
import { useCallback, useEffect, useState } from "react";
import {
  WebappCommandError,
  WebappManager,
} from "../application/webapp-manager";
import {
  getWebappActions,
  WebappActionId,
  WebappActionItem,
  WebappDiagnostics,
} from "../domain/webapp";
import { WebappPathForm } from "./WebappPathForm";

interface WebappManagerViewProps {
  readonly manager: WebappManager;
}

interface CommandErrorState {
  readonly title: string;
  readonly message: string;
  readonly tailLogs: string;
}

function formatDisplayPath(targetPath: string): string {
  const home = os.homedir();
  return targetPath.startsWith(home)
    ? `~${targetPath.slice(home.length)}`
    : targetPath;
}

function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getActionIcon(actionId: WebappActionId): Icon {
  switch (actionId) {
    case "configure-path":
    case "change-path":
      return Icon.Folder;
    case "install-and-build":
    case "install-deps":
      return Icon.Download;
    case "build":
    case "rebuild":
      return Icon.Hammer;
    case "start-and-open":
    case "open-browser":
      return Icon.Globe;
    case "start-background":
      return Icon.Play;
    case "copy-url":
      return Icon.Clipboard;
    case "restart":
      return Icon.ArrowClockwise;
    case "stop":
      return Icon.Stop;
  }
}

export function WebappManagerView({ manager }: WebappManagerViewProps) {
  const { push } = useNavigation();
  const [diagnostics, setDiagnostics] = useState<WebappDiagnostics | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [commandError, setCommandError] = useState<CommandErrorState | null>(
    null,
  );

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const next = await manager.inspect();
      setDiagnostics(next);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showToast({
        style: Toast.Style.Failure,
        title: "Impossible de vérifier l'état",
        message,
      });
    } finally {
      setIsLoading(false);
    }
  }, [manager]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openPathForm = useCallback(() => {
    const initialPath =
      diagnostics?.path.status === "valid"
        ? diagnostics.path.webDir
        : diagnostics?.path.status === "invalid"
          ? diagnostics.path.rawPath
          : undefined;

    push(
      <WebappPathForm
        manager={manager}
        initialPath={initialPath}
        onSaved={refresh}
      />,
    );
  }, [diagnostics, manager, push, refresh]);

  const runAction = useCallback(
    async (action: WebappActionItem) => {
      if (isBusy) {
        return;
      }

      if (action.id === "configure-path" || action.id === "change-path") {
        openPathForm();
        return;
      }

      if (action.id === "open-browser") {
        if (diagnostics?.server.state === "running") {
          await open(diagnostics.server.url);
        }
        return;
      }

      if (action.id === "copy-url") {
        if (diagnostics?.server.state === "running") {
          await Clipboard.copy(diagnostics.server.url);
          await showToast({
            style: Toast.Style.Success,
            title: "URL copiée",
            message: diagnostics.server.url,
          });
        }
        return;
      }

      setIsBusy(true);
      setCommandError(null);

      const toast = await showToast({
        style: Toast.Style.Animated,
        title: action.title,
      });

      try {
        switch (action.id) {
          case "install-and-build":
            toast.message = "pnpm install && pnpm generate...";
            await manager.installAndBuild();
            toast.style = Toast.Style.Success;
            toast.title = "Dépendances installées et webapp générée";
            toast.message = undefined;
            break;
          case "install-deps":
            toast.message = "pnpm install dans web/...";
            await manager.installDependencies();
            toast.style = Toast.Style.Success;
            toast.title = "Dépendances installées";
            toast.message = undefined;
            break;
          case "build":
          case "rebuild":
            toast.message = "pnpm generate dans web/...";
            await manager.rebuild();
            toast.style = Toast.Style.Success;
            toast.title = "Build statique terminé";
            toast.message = undefined;
            break;
          case "start-and-open": {
            const running = await manager.start();
            toast.style = Toast.Style.Success;
            toast.title = "Serveur démarré";
            toast.message = running.url;
            await open(running.url);
            break;
          }
          case "start-background": {
            const running = await manager.start();
            toast.style = Toast.Style.Success;
            toast.title = "Serveur démarré en arrière-plan";
            toast.message = running.url;
            break;
          }
          case "restart": {
            const running = await manager.restart();
            toast.style = Toast.Style.Success;
            toast.title = "Serveur redémarré";
            toast.message = running.url;
            break;
          }
          case "stop":
            await manager.stop();
            toast.style = Toast.Style.Success;
            toast.title = "Serveur arrêté";
            toast.message = undefined;
            break;
        }

        await refresh();
      } catch (error) {
        if (error instanceof WebappCommandError) {
          toast.style = Toast.Style.Failure;
          toast.title = error.message;
          toast.message = "Voir les logs dans la vue d'erreur";
          setCommandError({
            title: action.title,
            message: error.message,
            tailLogs: error.tailLogs,
          });
        } else {
          const message =
            error instanceof Error ? error.message : String(error);
          toast.style = Toast.Style.Failure;
          toast.title = "Action échouée";
          toast.message = message;
        }
        await refresh();
      } finally {
        setIsBusy(false);
      }
    },
    [diagnostics, isBusy, manager, openPathForm, refresh],
  );

  if (commandError) {
    return (
      <Detail
        navigationTitle={`Erreur — ${commandError.title}`}
        markdown={[
          `# ${commandError.message}`,
          "",
          "Dernières lignes de sortie :",
          "",
          "```text",
          commandError.tailLogs,
          "```",
        ].join("\n")}
        actions={
          <ActionPanel>
            <Action
              title="Retour à la gestion Webapp"
              icon={Icon.ArrowLeft}
              onAction={() => {
                setCommandError(null);
              }}
            />
            <Action.CopyToClipboard
              title="Copier les logs"
              content={commandError.tailLogs}
            />
          </ActionPanel>
        }
      />
    );
  }

  const actions = diagnostics ? getWebappActions(diagnostics) : [];
  const navigationTitle =
    diagnostics?.server.state === "running"
      ? `Webapp Grimoire · En cours :${diagnostics.server.port}`
      : "Webapp Grimoire · Arrêté";

  const refreshAction = (
    <Action
      title="Rafraîchir l'état"
      icon={Icon.ArrowClockwise}
      shortcut={Keyboard.Shortcut.Common.Refresh}
      onAction={() => {
        void refresh();
      }}
    />
  );

  return (
    <List
      isLoading={isLoading || isBusy}
      navigationTitle={navigationTitle}
      searchBarPlaceholder="Filtrer une action (démarrer, rebuild, arrêter, chemin)..."
    >
      <List.Section title="Actions">
        {actions.map((action) => (
          <List.Item
            key={action.id}
            icon={{
              source: getActionIcon(action.id),
              tintColor: action.primary ? Color.Green : Color.SecondaryText,
            }}
            title={action.title}
            subtitle={action.subtitle}
            accessories={
              action.primary
                ? [{ tag: { value: "Recommandé", color: Color.Green } }]
                : []
            }
            actions={
              <ActionPanel>
                <Action
                  title={action.title}
                  icon={getActionIcon(action.id)}
                  onAction={() => {
                    void runAction(action);
                  }}
                />
                {refreshAction}
              </ActionPanel>
            }
          />
        ))}
      </List.Section>

      {diagnostics && (
        <List.Section title="État local">
          <List.Item
            icon={{
              source: Icon.CircleFilled,
              tintColor:
                diagnostics.server.state === "running"
                  ? Color.Green
                  : Color.SecondaryText,
            }}
            title="Serveur local"
            subtitle={
              diagnostics.server.state === "running"
                ? `${diagnostics.server.url} (PID ${diagnostics.server.pid})`
                : "Arrêté"
            }
            accessories={[
              {
                tag:
                  diagnostics.server.state === "running"
                    ? { value: "En cours", color: Color.Green }
                    : { value: "Arrêté", color: Color.SecondaryText },
              },
            ]}
            actions={<ActionPanel>{refreshAction}</ActionPanel>}
          />

          <List.Item
            icon={{
              source: Icon.Folder,
              tintColor:
                diagnostics.path.status === "valid" ? Color.Blue : Color.Orange,
            }}
            title="Chemin du dépôt"
            subtitle={
              diagnostics.path.status === "valid"
                ? formatDisplayPath(diagnostics.path.webDir)
                : diagnostics.path.status === "invalid"
                  ? diagnostics.path.reason
                  : "Non configuré"
            }
            accessories={[
              {
                tag:
                  diagnostics.path.status === "valid"
                    ? { value: "Valide", color: Color.Green }
                    : { value: "À configurer", color: Color.Orange },
              },
            ]}
            actions={
              <ActionPanel>
                <Action
                  title="Modifier le chemin du dépôt"
                  icon={Icon.Folder}
                  onAction={openPathForm}
                />
                {refreshAction}
              </ActionPanel>
            }
          />

          <List.Item
            icon={{
              source: Icon.Box,
              tintColor: diagnostics.dependenciesInstalled
                ? Color.Green
                : Color.Orange,
            }}
            title="Dépendances (web/node_modules)"
            accessories={[
              {
                tag: diagnostics.dependenciesInstalled
                  ? { value: "Installées", color: Color.Green }
                  : { value: "Manquantes", color: Color.Orange },
              },
            ]}
            actions={<ActionPanel>{refreshAction}</ActionPanel>}
          />

          <List.Item
            icon={{
              source: Icon.Hammer,
              tintColor: diagnostics.build.ready ? Color.Green : Color.Orange,
            }}
            title="Build statique (web/.output/public)"
            subtitle={
              diagnostics.build.ready
                ? `Généré le ${formatShortDate(diagnostics.build.builtAt)}`
                : "Non généré"
            }
            accessories={[
              {
                tag: diagnostics.build.ready
                  ? { value: "Prêt", color: Color.Green }
                  : { value: "Manquant", color: Color.Orange },
              },
            ]}
            actions={<ActionPanel>{refreshAction}</ActionPanel>}
          />
        </List.Section>
      )}
    </List>
  );
}
