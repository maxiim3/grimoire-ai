import { fileURLToPath } from "node:url";
import { defineCollection, defineContentConfig, z } from "@nuxt/content";

const PROMPTS_SOURCE_DIR = fileURLToPath(
  new URL("../assets/prompts", import.meta.url),
);

export default defineContentConfig({
  collections: {
    prompts: defineCollection({
      type: "page",
      source: {
        cwd: PROMPTS_SOURCE_DIR,
        include: "*.md",
        exclude: ["_*.md"],
      },
      schema: z.object({
        title: z.string(),
        category: z.string(),
        usageNote: z.string(),
        tags: z.array(z.string()).default([]),
        contextTags: z.array(z.string()).default([]),
        rawbody: z.string(),
      }),
    }),
    catalogConfig: defineCollection({
      type: "data",
      source: {
        cwd: PROMPTS_SOURCE_DIR,
        include: "config.json",
      },
      schema: z.object({
        categories: z.array(
          z.object({
            id: z.string(),
            label: z.string(),
            order: z.number(),
          }),
        ),
        tags: z.array(
          z.object({
            id: z.string(),
            label: z.string(),
          }),
        ),
      }),
    }),
  },
});
