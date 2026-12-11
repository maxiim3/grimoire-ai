export const DEFAULT_WEBAPP_PORT = 4173;
export const WEBAPP_PACKAGE_NAME = "grimoire-web";

export interface WebappServerRecord {
  readonly pid: number;
  readonly port: number;
  readonly webDir: string;
  readonly startedAt: string;
}

export type WebappServerStatus =
  | {
      readonly state: "running";
      readonly pid: number;
      readonly port: number;
      readonly url: string;
      readonly webDir: string;
      readonly startedAt: string;
    }
  | {
      readonly state: "stopped";
    };

export type WebappPathStatus =
  | { readonly status: "missing" }
  | {
      readonly status: "invalid";
      readonly rawPath: string;
      readonly reason: string;
    }
  | {
      readonly status: "valid";
      readonly rawPath: string;
      readonly webDir: string;
      readonly outputDir: string;
    };

export type WebappBuildStatus =
  | { readonly ready: true; readonly builtAt: string }
  | { readonly ready: false };

export interface WebappDiagnostics {
  readonly path: WebappPathStatus;
  readonly dependenciesInstalled: boolean;
  readonly build: WebappBuildStatus;
  readonly server: WebappServerStatus;
}

export type WebappActionId =
  | "configure-path"
  | "install-and-build"
  | "build"
  | "start-and-open"
  | "start-background"
  | "open-browser"
  | "copy-url"
  | "restart"
  | "stop"
  | "rebuild"
  | "install-deps"
  | "change-path";

export interface WebappActionItem {
  readonly id: WebappActionId;
  readonly title: string;
  readonly subtitle: string;
  readonly primary?: boolean;
}

export function getWebappActions(
  diagnostics: WebappDiagnostics,
): readonly WebappActionItem[] {
  if (diagnostics.path.status !== "valid") {
    return [
      {
        id: "configure-path",
        title: "Configurer le chemin du dépôt",
        subtitle: "Sélectionner le dépôt local grimoire-ai ou son dossier web/",
        primary: true,
      },
    ];
  }

  if (diagnostics.server.state === "running") {
    return [
      {
        id: "open-browser",
        title: "Ouvrir dans le navigateur",
        subtitle: diagnostics.server.url,
        primary: true,
      },
      {
        id: "copy-url",
        title: "Copier l'URL locale",
        subtitle: diagnostics.server.url,
      },
      {
        id: "stop",
        title: "Arrêter le serveur",
        subtitle: `Couper le processus (PID ${diagnostics.server.pid})`,
      },
      {
        id: "restart",
        title: "Redémarrer le serveur",
        subtitle: "Relancer le serveur HTTP statique",
      },
      {
        id: "rebuild",
        title: "Rebuild la webapp (pnpm generate)",
        subtitle: "Régénérer le site statique après modification de Prompts",
      },
      {
        id: "install-deps",
        title: "Installer / mettre à jour les dépendances",
        subtitle: "Exécuter pnpm install dans web/",
      },
      {
        id: "change-path",
        title: "Modifier le chemin du dépôt",
        subtitle: diagnostics.path.webDir,
      },
    ];
  }

  if (!diagnostics.dependenciesInstalled) {
    return [
      {
        id: "install-and-build",
        title: "Installer les dépendances & Build",
        subtitle: "Exécuter pnpm install puis pnpm generate dans web/",
        primary: true,
      },
      {
        id: "install-deps",
        title: "Installer uniquement les dépendances",
        subtitle: "Exécuter pnpm install dans web/",
      },
      {
        id: "change-path",
        title: "Modifier le chemin du dépôt",
        subtitle: diagnostics.path.webDir,
      },
    ];
  }

  if (!diagnostics.build.ready) {
    return [
      {
        id: "build",
        title: "Build la webapp (pnpm generate)",
        subtitle: "Générer le site statique dans web/.output/public",
        primary: true,
      },
      {
        id: "install-deps",
        title: "Réinstaller les dépendances",
        subtitle: "Exécuter pnpm install dans web/",
      },
      {
        id: "change-path",
        title: "Modifier le chemin du dépôt",
        subtitle: diagnostics.path.webDir,
      },
    ];
  }

  return [
    {
      id: "start-and-open",
      title: "Démarrer et ouvrir dans le navigateur",
      subtitle: "Lancer le serveur statique local et ouvrir la webapp",
      primary: true,
    },
    {
      id: "start-background",
      title: "Démarrer en arrière-plan",
      subtitle: "Lancer le serveur statique sans ouvrir le navigateur",
    },
    {
      id: "rebuild",
      title: "Rebuild la webapp (pnpm generate)",
      subtitle: "Régénérer le site statique dans web/.output/public",
    },
    {
      id: "install-deps",
      title: "Installer / mettre à jour les dépendances",
      subtitle: "Exécuter pnpm install dans web/",
    },
    {
      id: "change-path",
      title: "Modifier le chemin du dépôt",
      subtitle: diagnostics.path.webDir,
    },
  ];
}

export function formatTailLogs(output: string, maxLines = 25): string {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
  if (lines.length <= maxLines) {
    return lines.join("\n");
  }
  return lines.slice(-maxLines).join("\n");
}
