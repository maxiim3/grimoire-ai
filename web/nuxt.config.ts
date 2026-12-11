import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { normalizeBaseUrl } from "./app/utils/base-url";
import { getPublishedPromptRoutes } from "./app/utils/catalog";

const PROMPTS_SOURCE_DIR = fileURLToPath(
  new URL("../assets/prompts", import.meta.url),
);

const promptRoutes = getPublishedPromptRoutes(readdirSync(PROMPTS_SOURCE_DIR));
const baseURL = normalizeBaseUrl(process.env.NUXT_APP_BASE_URL);

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  modules: ["@nuxt/content"],
  content: {
    experimental: {
      sqliteConnector: "native",
    },
  },
  css: ["~/assets/css/main.css"],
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
      ],
    },
  },
  nitro: {
    prerender: {
      crawlLinks: true,
      routes: ["/", "/404.html", ...promptRoutes],
    },
  },
});
