import type {
  CatalogBucket,
  CatalogIndex,
  CatalogManifest,
} from "../domain/catalog-schema";
import { normalizeBaseUrl } from "../../shared/base-url";

export type ArtifactStoreErrorCode =
  | "OFFLINE"
  | "NETWORK_ERROR"
  | "NOT_FOUND"
  | "INVALID_ARTIFACT";

export class ArtifactStoreError extends Error {
  readonly code: ArtifactStoreErrorCode;

  constructor(
    code: ArtifactStoreErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ArtifactStoreError";
    this.code = code;
  }
}

export interface ArtifactStore {
  loadManifest(): Promise<CatalogManifest>;
  loadIndex(indexFile: string): Promise<CatalogIndex>;
  loadBucket(bucketFile: string): Promise<CatalogBucket>;
}

export interface StaticArtifactStoreOptions {
  readonly baseURL?: string;
  readonly fetcher?: typeof fetch;
  readonly readLocalFile?: (relativePath: string) => Promise<string>;
}

function resolveArtifactUrl(baseURL: string, relativePath: string): string {
  const cleanPath = relativePath.replace(/^\/+/, "");
  return `${normalizeBaseUrl(baseURL)}${cleanPath}`;
}

async function readJsonFromLocal<T>(
  readLocalFile: (relativePath: string) => Promise<string>,
  relativePath: string,
): Promise<T> {
  const cleanPath = relativePath.replace(/^\/+/, "");
  try {
    const raw = await readLocalFile(cleanPath);
    return JSON.parse(raw) as T;
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err?.code === "ENOENT") {
      throw new ArtifactStoreError(
        "NOT_FOUND",
        `Artifact not found: ${cleanPath}`,
        { cause: error },
      );
    }
    throw new ArtifactStoreError(
      "INVALID_ARTIFACT",
      `Failed to read artifact: ${cleanPath}`,
      { cause: error },
    );
  }
}

async function fetchJsonArtifact<T>(
  url: string,
  fetcher: typeof fetch,
  noCache: boolean,
): Promise<T> {
  if (
    typeof navigator !== "undefined" &&
    "onLine" in navigator &&
    navigator.onLine === false
  ) {
    throw new ArtifactStoreError("OFFLINE", `Device is offline while loading ${url}`);
  }

  let response: Response;
  try {
    response = await fetcher(url, noCache ? { cache: "no-cache" } : undefined);
  } catch (error) {
    const isOffline =
      typeof navigator !== "undefined" &&
      "onLine" in navigator &&
      navigator.onLine === false;
    throw new ArtifactStoreError(
      isOffline ? "OFFLINE" : "NETWORK_ERROR",
      `Network failure while loading ${url}`,
      { cause: error },
    );
  }

  if (response.status === 404) {
    throw new ArtifactStoreError("NOT_FOUND", `Artifact not found (404): ${url}`);
  }
  if (!response.ok) {
    throw new ArtifactStoreError(
      "NETWORK_ERROR",
      `HTTP ${response.status} while loading ${url}`,
    );
  }

  try {
    return (await response.json()) as T;
  } catch (error) {
    throw new ArtifactStoreError(
      "INVALID_ARTIFACT",
      `Invalid JSON payload from ${url}`,
      { cause: error },
    );
  }
}

export function createStaticArtifactStore(
  options: StaticArtifactStoreOptions = {},
): ArtifactStore {
  const baseURL = normalizeBaseUrl(options.baseURL);
  const readLocalFile = options.readLocalFile;
  const fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);

  const loadJson = async <T>(
    relativePath: string,
    noCache = false,
  ): Promise<T> => {
    if (readLocalFile) {
      return readJsonFromLocal<T>(readLocalFile, relativePath);
    }
    return fetchJsonArtifact<T>(
      resolveArtifactUrl(baseURL, relativePath),
      fetcher,
      noCache,
    );
  };

  return {
    loadManifest: () => loadJson<CatalogManifest>("catalog-manifest.json", true),
    loadIndex: (indexFile) => loadJson<CatalogIndex>(indexFile, false),
    loadBucket: (bucketFile) => loadJson<CatalogBucket>(bucketFile, false),
  };
}

export interface InMemoryArtifactDataset {
  readonly manifest: CatalogManifest;
  readonly index: CatalogIndex;
  readonly buckets: ReadonlyMap<string, CatalogBucket>;
}

export type InMemoryFailureMode = "offline" | "network" | "not-found" | null;

export interface InMemoryArtifactStoreStats {
  readonly manifestLoads: number;
  readonly indexLoads: number;
  readonly bucketLoads: number;
  readonly loadedBucketFiles: readonly string[];
}

export interface InMemoryArtifactStore extends ArtifactStore {
  readonly stats: InMemoryArtifactStoreStats;
  setFailureMode(mode: InMemoryFailureMode): void;
  replaceDataset(dataset: InMemoryArtifactDataset): void;
}

export function createInMemoryArtifactStore(
  initialDataset: InMemoryArtifactDataset,
): InMemoryArtifactStore {
  let dataset = initialDataset;
  let failureMode: InMemoryFailureMode = null;

  let manifestLoads = 0;
  let indexLoads = 0;
  let bucketLoads = 0;
  const loadedBucketFiles: string[] = [];

  function checkFailure(resource: string): void {
    if (failureMode === "offline") {
      throw new ArtifactStoreError(
        "OFFLINE",
        `Simulated offline error loading ${resource}`,
      );
    }
    if (failureMode === "network") {
      throw new ArtifactStoreError(
        "NETWORK_ERROR",
        `Simulated network error loading ${resource}`,
      );
    }
    if (failureMode === "not-found") {
      throw new ArtifactStoreError(
        "NOT_FOUND",
        `Simulated 404 loading ${resource}`,
      );
    }
  }

  return {
    get stats(): InMemoryArtifactStoreStats {
      return {
        manifestLoads,
        indexLoads,
        bucketLoads,
        loadedBucketFiles: [...loadedBucketFiles],
      };
    },

    setFailureMode(mode: InMemoryFailureMode): void {
      failureMode = mode;
    },

    replaceDataset(nextDataset: InMemoryArtifactDataset): void {
      dataset = nextDataset;
    },

    async loadManifest(): Promise<CatalogManifest> {
      checkFailure("catalog-manifest.json");
      manifestLoads++;
      return dataset.manifest;
    },

    async loadIndex(indexFile: string): Promise<CatalogIndex> {
      checkFailure(indexFile);
      if (dataset.manifest.indexFile !== indexFile) {
        throw new ArtifactStoreError(
          "NOT_FOUND",
          `Index file not found: ${indexFile}`,
        );
      }
      indexLoads++;
      return dataset.index;
    },

    async loadBucket(bucketFile: string): Promise<CatalogBucket> {
      checkFailure(bucketFile);
      const bucket = dataset.buckets.get(bucketFile);
      if (!bucket) {
        throw new ArtifactStoreError(
          "NOT_FOUND",
          `Bucket file not found: ${bucketFile}`,
        );
      }
      bucketLoads++;
      loadedBucketFiles.push(bucketFile);
      return bucket;
    },
  };
}
