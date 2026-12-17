import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
const vueEntry = require.resolve("vue", {
  paths: [fileURLToPath(new URL("./node_modules/nuxt", import.meta.url))],
});

export default defineConfig({
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./app", import.meta.url)),
      "@grimoire/core": fileURLToPath(new URL("../core", import.meta.url)),
      vue: vueEntry,
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
