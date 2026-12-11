import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import {
  compileCatalogFromDir,
  getPrerenderThreshold,
  writeCatalogArtifacts,
} from "./app/infrastructure/catalog-compiler";
import { getPromptRoute } from "./app/utils/catalog";
import { normalizeBaseUrl } from "./shared/base-url";

const PROMPTS_SOURCE_DIR = fileURLToPath(
  new URL("../assets/prompts", import.meta.url),
);
const COMPILED_CATALOG_DIR = fileURLToPath(
  new URL("./.nuxt/catalog-public", import.meta.url),
);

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

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  modules: [],
  css: ["~/assets/css/main.css"],
  vite: {
    plugins: [tailwindcss()],
  },
  runtimeConfig: {
    catalogDir: COMPILED_CATALOG_DIR,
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
          name: "description",
          content:
            "Catalogue partagé de Prompts éprouvés pour agents IA, classés par Category et prêts à copier.",
        },
        {
          name: "color-scheme",
          content: "light dark",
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
    ],
    prerender: {
      crawlLinks: true,
      routes: ["/", "/404.html", ...promptRoutes],
    },
  },
});
