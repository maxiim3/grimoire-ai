import { describe, expect, it } from "vitest";
import {
  buildPwaManifest,
  buildWorkboxConfig,
  PWA_THEME_COLOR,
} from "../shared/pwa";

describe("buildPwaManifest", () => {
  it("builds a valid manifest for root baseURL '/'", () => {
    const manifest = buildPwaManifest("/");

    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.short_name).toBe("Grimoire");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe(PWA_THEME_COLOR);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);

    expect(manifest.icons).toEqual([
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ]);
  });

  it("prefixes id, start_url, scope, and all icon srcs with normalized baseURL '/grimoire-ai/'", () => {
    const manifest = buildPwaManifest("grimoire-ai");

    expect(manifest.id).toBe("/grimoire-ai/");
    expect(manifest.start_url).toBe("/grimoire-ai/");
    expect(manifest.scope).toBe("/grimoire-ai/");
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith("/grimoire-ai/icons/")).toBe(true);
    }
  });
});

describe("buildWorkboxConfig", () => {
  it("configures 50 -> 10k safe caching and baseURL-aware navigation fallback", () => {
    const wb = buildWorkboxConfig("/grimoire-ai/");

    expect(wb.skipWaiting).toBe(true);
    expect(wb.clientsClaim).toBe(true);
    expect(wb.cleanupOutdatedCaches).toBe(true);
    expect(wb.navigateFallback).toBe("/grimoire-ai/");

    // Precache includes app shell + catalog-index, never buckets
    expect(wb.globPatterns).toContain("catalog-index.*.json");
    expect(wb.globIgnores).toContain("chunks/**");

    // Ignores Raycast query parameters (?q=&category=&tag=)
    expect(wb.ignoreURLParametersMatching.some((re) => re.test("q"))).toBe(
      true,
    );
    expect(
      wb.ignoreURLParametersMatching.some((re) => re.test("category")),
    ).toBe(true);
    expect(wb.ignoreURLParametersMatching.some((re) => re.test("tag"))).toBe(
      true,
    );

    // Runtime caching rules: NetworkFirst on catalog-manifest.json, CacheFirst LRU 60 on chunks/bucket-*.json
    const manifestRule = wb.runtimeCaching.find((rule) =>
      rule.urlPattern.test("https://example.com/grimoire-ai/catalog-manifest.json"),
    );
    expect(manifestRule?.handler).toBe("NetworkFirst");

    const bucketRule = wb.runtimeCaching.find((rule) =>
      rule.urlPattern.test(
        "https://example.com/grimoire-ai/chunks/bucket-0.deadbeef1234.json",
      ),
    );
    expect(bucketRule?.handler).toBe("CacheFirst");
    expect(bucketRule?.options.expiration?.maxEntries).toBe(60);
  });

  it("derives root navigateFallback for baseURL '/'", () => {
    const wb = buildWorkboxConfig("/");
    expect(wb.navigateFallback).toBe("/");
  });
});
