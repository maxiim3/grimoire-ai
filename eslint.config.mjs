import { defineConfig } from "eslint/config";
import raycastConfig from "@raycast/eslint-config";

export default defineConfig([
  {
    ignores: [
      "dist/**",
      "coverage/**",
      "node_modules/**",
      "raycast-env.d.ts",
      "web/**",
    ],
  },
  ...raycastConfig,
  {
    rules: {
      // UI is in French (v1); English Title Case does not apply to French action labels.
      "@raycast/prefer-title-case": "off",
    },
  },
]);
