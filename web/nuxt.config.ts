import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import {
  compileCatalogFromDir,
  getPrerenderThreshold,
  writeCatalogArtifacts,
} from "./app/infrastructure/catalog-compiler";
import { getPromptRoute } from "./app/utils/catalog";
import { normalizeBaseUrl } from "./shared/base-url";
import { shouldServeSkillSnapshot } from "./shared/skill-snapshot";
import {
  buildPwaManifest,
  buildWorkboxConfig,
  PWA_THEME_COLOR,
} from "./shared/pwa";

const PROMPTS_SOURCE_DIR = fileURLToPath(
  new URL("../assets/prompts", import.meta.url),
);
const COMPILED_CATALOG_DIR = fileURLToPath(
  new URL("./.nuxt/catalog-public", import.meta.url),
);
// Instantané personnel des skills (pnpm skills:snapshot), ignoré par git.
const SKILL_SNAPSHOT_DIR = fileURLToPath(new URL("./.local", import.meta.url));

function buildCatalogArtifacts() {
  const compiled = compileCatalogFromDir(PROMPTS_SOURCE_DIR);
  writeCatalogArtifacts(COMPILED_CATALOG_DIR, compiled);
  return compiled;
}

const initialCompiled = buildCatalogArtifacts();
const prerenderThreshold = getPrerenderThreshold(
  process.env.NUXT_PRERENDER_THRESHOLD,
);
const promptRoutes =
  initialCompiled.manifest.promptCount <= prerenderThreshold
    ? initialCompiled.index.prompts.map((prompt) => getPromptRoute(prompt.id))
    : [];
const baseURL = normalizeBaseUrl(process.env.NUXT_APP_BASE_URL);
const serveSkillSnapshot = shouldServeSkillSnapshot({
  snapshotDir: SKILL_SNAPSHOT_DIR,
  baseURL,
  env: process.env,
});
const STATIC_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  alias: {
    "@grimoire/core": fileURLToPath(new URL("../core", import.meta.url)),
  },
  modules: ["@vite-pwa/nuxt"],
  css: ["~/assets/css/main.css"],
  vite: {
    plugins: [tailwindcss()],
  },
  pwa: {
    registerType: "autoUpdate",
    scope: baseURL,
    base: baseURL,
    manifest: buildPwaManifest(baseURL),
    generateSW: buildWorkboxConfig(baseURL),
    client: {
      installPrompt: false,
      registerPlugin: true,
    },
    devOptions: {
      enabled: false,
    },
  },
  runtimeConfig: {
    catalogDir: COMPILED_CATALOG_DIR,
    public: {
      // Vrai seulement quand l'instantané local est embarqué dans cette build.
      skillsSnapshotAvailable: serveSkillSnapshot,
    },
  },
  hooks: {
    "build:before": () => {
      buildCatalogArtifacts();
    },
  },
  app: {
    baseURL,
    head: {
      htmlAttrs: { lang: "fr" },
      title: "Grimoire — Catalogue de Prompts pour agents IA",
      meta: [
        {
          "http-equiv": "Content-Security-Policy",
          content: STATIC_CONTENT_SECURITY_POLICY,
        },
        {
          name: "description",
          content:
            "Catalogue partagé de Prompts éprouvés pour agents IA, classés par Category et prêts à copier.",
        },
        {
          name: "color-scheme",
          content: "light dark",
        },
        {
          name: "theme-color",
          content: PWA_THEME_COLOR,
        },
      ],
      link: [
        {
          rel: "manifest",
          href: `${baseURL}manifest.webmanifest`,
        },
        {
          rel: "icon",
          type: "image/svg+xml",
          href: `${baseURL}icons/icon.svg`,
        },
        {
          rel: "apple-touch-icon",
          href: `${baseURL}icons/icon-192.png`,
        },
      ],
      script: [
        {
          innerHTML: `(function(){try{var k='grimoire-theme';var s=localStorage.getItem(k);var d=s==='dark'||(s!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';}else{document.documentElement.dataset.theme='light';}}catch(e){}})();`,
        },
      ],
    },
  },
  nitro: {
    publicAssets: [
      {
        dir: COMPILED_CATALOG_DIR,
        baseURL: "/",
      },
      ...(serveSkillSnapshot
        ? [{ dir: SKILL_SNAPSHOT_DIR, baseURL: "/" }]
        : []),
    ],
    prerender: {
      crawlLinks: true,
      routes: ["/", "/404.html", "/skills", ...promptRoutes],
    },
  },
});
