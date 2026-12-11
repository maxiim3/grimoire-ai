export type PwaUpdateReason = "build-id-changed" | "sw-controller-changed";

export interface PwaUpdateEvent {
  reason: PwaUpdateReason;
  buildId: string | null;
}

export interface PwaUpdateWatcherOptions {
  hadInitialController?: boolean;
  fetchBuildId: () => Promise<string | null>;
  onUpdateAvailable: (event: PwaUpdateEvent) => void;
}

export interface PwaUpdateWatcher {
  getCurrentBuildId: () => string | null;
  checkManifest: () => Promise<boolean>;
  notifyControllerChange: () => void;
}

export function createPwaUpdateWatcher(
  options: PwaUpdateWatcherOptions,
): PwaUpdateWatcher {
  let currentBuildId: string | null = null;
  let notified = false;
  const hadInitialController = Boolean(options.hadInitialController);

  function emitUpdate(event: PwaUpdateEvent) {
    if (notified) {
      return;
    }
    notified = true;
    options.onUpdateAvailable(event);
  }

  return {
    getCurrentBuildId() {
      return currentBuildId;
    },

    async checkManifest() {
      let fetchedBuildId: string | null = null;
      try {
        fetchedBuildId = await options.fetchBuildId();
      } catch {
        return false;
      }

      if (!fetchedBuildId) {
        return false;
      }

      if (currentBuildId === null) {
        currentBuildId = fetchedBuildId;
        return false;
      }

      if (fetchedBuildId !== currentBuildId) {
        currentBuildId = fetchedBuildId;
        emitUpdate({
          reason: "build-id-changed",
          buildId: fetchedBuildId,
        });
        return true;
      }

      return false;
    },

    notifyControllerChange() {
      if (!hadInitialController) {
        return;
      }
      emitUpdate({
        reason: "sw-controller-changed",
        buildId: currentBuildId,
      });
    },
  };
}
