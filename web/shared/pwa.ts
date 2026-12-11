import { normalizeBaseUrl } from "./base-url";

export const PWA_THEME_COLOR = "#1d4ed8";
export const PWA_BACKGROUND_COLOR = "#f8f9fa";

export interface PwaManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: "any" | "maskable";
}

export interface PwaManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  start_url: string;
  scope: string;
  display: "standalone";
  theme_color: string;
  background_color: string;
  icons: PwaManifestIcon[];
}

export interface WorkboxRuntimeCachingRule {
  urlPattern: RegExp;
  handler: "NetworkFirst" | "CacheFirst";
  options: {
    cacheName: string;
    networkTimeoutSeconds?: number;
    expiration?: {
      maxEntries: number;
      maxAgeSeconds?: number;
    };
    cacheableResponse?: {
      statuses: number[];
    };
  };
}

export interface WorkboxConfig {
  globPatterns: string[];
  globIgnores: string[];
  navigateFallback: string;
  navigateFallbackDenylist: RegExp[];
  ignoreURLParametersMatching: RegExp[];
  skipWaiting: boolean;
  clientsClaim: boolean;
  cleanupOutdatedCaches: boolean;
  runtimeCaching: WorkboxRuntimeCachingRule[];
}

export function buildPwaManifest(rawBaseUrl?: string | null): PwaManifest {
  const baseURL = normalizeBaseUrl(rawBaseUrl ?? undefined);

  return {
    id: baseURL,
    name: "Grimoire — Catalogue de Prompts pour agents IA",
    short_name: "Grimoire",
    description:
      "Catalogue partagé de Prompts éprouvés pour agents IA, classés par Category et prêts à copier.",
    lang: "fr",
    start_url: baseURL,
    scope: baseURL,
    display: "standalone",
    theme_color: PWA_THEME_COLOR,
    background_color: PWA_BACKGROUND_COLOR,
    icons: [
      {
        src: `${baseURL}icons/icon-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${baseURL}icons/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${baseURL}icons/icon-maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

export function buildWorkboxConfig(rawBaseUrl?: string | null): WorkboxConfig {
  const baseURL = normalizeBaseUrl(rawBaseUrl ?? undefined);

  return {
    globPatterns: [
      "index.html",
      "404.html",
      "_nuxt/*.{js,css}",
      "catalog-index.*.json",
      "icons/*.{png,svg}",
    ],
    globIgnores: [
      "chunks/**",
      "**/chunks/bucket-*.json",
      "prompts/**",
    ],
    navigateFallback: baseURL,
    navigateFallbackDenylist: [
      /\/_nuxt\//,
      /\/chunks\//,
      /\.(?:json|js|mjs|css|png|svg|ico|webmanifest)$/i,
    ],
    ignoreURLParametersMatching: [/.*/],
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        urlPattern: /\/catalog-manifest\.json(?:\?.*)?$/,
        handler: "NetworkFirst",
        options: {
          cacheName: "grimoire-catalog-manifest",
          networkTimeoutSeconds: 3,
          expiration: {
            maxEntries: 4,
            maxAgeSeconds: 60 * 60 * 24 * 7,
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
      {
        urlPattern: /\/chunks\/bucket-\d+\.[a-f0-9]+\.json(?:\?.*)?$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "grimoire-catalog-buckets",
          expiration: {
            maxEntries: 60,
            maxAgeSeconds: 60 * 60 * 24 * 30,
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
      {
        urlPattern: /\/_nuxt\/.+\.(?:js|mjs|css)(?:\?.*)?$/i,
        handler: "CacheFirst",
        options: {
          cacheName: "grimoire-nuxt-assets",
          expiration: {
            maxEntries: 60,
            maxAgeSeconds: 60 * 60 * 24 * 30,
          },
          cacheableResponse: {
            statuses: [0, 200],
          },
        },
      },
    ],
  };
}
