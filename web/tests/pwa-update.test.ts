import { describe, expect, it, vi } from "vitest";
import { createPwaUpdateWatcher } from "../app/utils/pwa-update";

describe("createPwaUpdateWatcher", () => {
  it("records the initial buildId without triggering an update", async () => {
    const onUpdateAvailable = vi.fn();
    const watcher = createPwaUpdateWatcher({
      fetchBuildId: async () => "build-001",
      onUpdateAvailable,
    });

    const changed = await watcher.checkManifest();

    expect(changed).toBe(false);
    expect(watcher.getCurrentBuildId()).toBe("build-001");
    expect(onUpdateAvailable).not.toHaveBeenCalled();
  });

  it("triggers onUpdateAvailable when catalog-manifest buildId changes", async () => {
    const buildIds = ["build-001", "build-001", "build-002"];
    const onUpdateAvailable = vi.fn();
    const watcher = createPwaUpdateWatcher({
      fetchBuildId: async () => buildIds.shift() ?? "build-002",
      onUpdateAvailable,
    });

    expect(await watcher.checkManifest()).toBe(false);
    expect(await watcher.checkManifest()).toBe(false);
    expect(onUpdateAvailable).not.toHaveBeenCalled();

    expect(await watcher.checkManifest()).toBe(true);
    expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).toHaveBeenCalledWith({
      reason: "build-id-changed",
      buildId: "build-002",
    });
  });

  it("ignores offline / network errors gracefully during manifest check", async () => {
    const onUpdateAvailable = vi.fn();
    const watcher = createPwaUpdateWatcher({
      fetchBuildId: async () => {
        throw new Error("Offline");
      },
      onUpdateAvailable,
    });

    await expect(watcher.checkManifest()).resolves.toBe(false);
    expect(onUpdateAvailable).not.toHaveBeenCalled();
  });

  it("triggers onUpdateAvailable on SW controllerchange only when a previous controller existed", () => {
    const onUpdateAvailable = vi.fn();

    const firstInstallWatcher = createPwaUpdateWatcher({
      hadInitialController: false,
      fetchBuildId: async () => null,
      onUpdateAvailable,
    });
    firstInstallWatcher.notifyControllerChange();
    expect(onUpdateAvailable).not.toHaveBeenCalled();

    const updateWatcher = createPwaUpdateWatcher({
      hadInitialController: true,
      fetchBuildId: async () => null,
      onUpdateAvailable,
    });
    updateWatcher.notifyControllerChange();
    expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).toHaveBeenCalledWith({
      reason: "sw-controller-changed",
      buildId: null,
    });
  });
});
