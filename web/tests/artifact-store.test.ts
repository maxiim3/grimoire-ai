import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ArtifactStoreError,
  createStaticArtifactStore,
} from "../app/infrastructure/artifact-store";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createStaticArtifactStore — offline PWA behavior", () => {
  it("calls fetcher even when navigator.onLine is false so the Service Worker can serve cached artifacts", async () => {
    vi.stubGlobal("navigator", { onLine: false });

    const manifestPayload = {
      schemaVersion: 1,
      buildId: "offline-build",
      promptCount: 1,
      indexFile: "catalog-index.offline.json",
      bucketCount: 1,
      buckets: [
        {
          bucketId: 0,
          file: "chunks/bucket-0.offline.json",
          count: 1,
        },
      ],
    };

    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(manifestPayload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const store = createStaticArtifactStore({
      baseURL: "/grimoire-ai/",
      fetcher,
    });

    const manifest = await store.loadManifest();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      "/grimoire-ai/catalog-manifest.json",
      { cache: "no-cache" },
    );
    expect(manifest).toEqual(manifestPayload);
  });

  it("throws ArtifactStoreError('OFFLINE') when fetcher rejects while navigator.onLine is false", async () => {
    vi.stubGlobal("navigator", { onLine: false });

    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const store = createStaticArtifactStore({
      baseURL: "/",
      fetcher,
    });

    await expect(store.loadManifest()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ArtifactStoreError && err.code === "OFFLINE",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("throws ArtifactStoreError('NETWORK_ERROR') when fetcher rejects while navigator.onLine is true", async () => {
    vi.stubGlobal("navigator", { onLine: true });

    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    const store = createStaticArtifactStore({
      baseURL: "/",
      fetcher,
    });

    await expect(store.loadManifest()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ArtifactStoreError && err.code === "NETWORK_ERROR",
    );
  });
});
