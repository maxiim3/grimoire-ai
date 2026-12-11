<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { normalizeBaseUrl } from "~/utils/base-url";
import { createPwaUpdateWatcher } from "~/utils/pwa-update";

const updateAvailable = ref(false);
const dismissed = ref(false);

const config = useRuntimeConfig();
const baseURL = normalizeBaseUrl(config.app.baseURL);

let cleanup: (() => void) | null = null;

function reloadPage() {
  if (typeof window !== "undefined") {
    window.location.reload();
  }
}

function dismissBanner() {
  dismissed.value = true;
}

onMounted(() => {
  if (typeof window === "undefined") {
    return;
  }

  const swContainer =
    "serviceWorker" in navigator ? navigator.serviceWorker : null;

  const watcher = createPwaUpdateWatcher({
    hadInitialController: Boolean(swContainer?.controller),
    fetchBuildId: async () => {
      const response = await fetch(`${baseURL}catalog-manifest.json`, {
        cache: "no-store",
      });
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as { buildId?: unknown };
      return typeof data?.buildId === "string" && data.buildId.length > 0
        ? data.buildId
        : null;
    },
    onUpdateAvailable: () => {
      updateAvailable.value = true;
      dismissed.value = false;
    },
  });

  const handleControllerChange = () => {
    watcher.notifyControllerChange();
  };

  const checkForUpdates = () => {
    void watcher.checkManifest();
    if (swContainer) {
      void swContainer
        .getRegistration(baseURL)
        .then((registration) => registration?.update())
        .catch(() => {});
    }
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      checkForUpdates();
    }
  };

  // Record initial buildId once mounted
  void watcher.checkManifest();

  swContainer?.addEventListener("controllerchange", handleControllerChange);
  window.addEventListener("focus", checkForUpdates);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  cleanup = () => {
    swContainer?.removeEventListener(
      "controllerchange",
      handleControllerChange,
    );
    window.removeEventListener("focus", checkForUpdates);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
});

onBeforeUnmount(() => {
  cleanup?.();
  cleanup = null;
});
</script>

<template>
  <div
    v-if="updateAvailable && !dismissed"
    role="status"
    aria-live="polite"
    class="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg"
    style="
      background-color: var(--bg-surface);
      border-color: var(--border-strong);
      color: var(--ink-primary);
    "
  >
    <span class="flex-1 font-medium">
      Nouvelle version du catalogue disponible.
    </span>
    <button
      type="button"
      class="cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold text-white transition-colors"
      style="background-color: var(--accent)"
      @click="reloadPage"
    >
      Actualiser
    </button>
    <button
      type="button"
      class="cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium transition-colors"
      style="
        border-color: var(--border-subtle);
        color: var(--ink-muted);
      "
      aria-label="Fermer la notification de mise à jour"
      @click="dismissBanner"
    >
      Plus tard
    </button>
  </div>
</template>
