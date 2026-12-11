import { describe, expect, it } from "vitest";
import { normalizeBaseUrl } from "../app/utils/base-url";
import { normalizeBaseUrl as sharedNormalizeBaseUrl } from "../shared/base-url";

describe("normalizeBaseUrl", () => {
  it("defaults to root slash when input is undefined, empty, or whitespace", () => {
    expect(normalizeBaseUrl(undefined)).toBe("/");
    expect(normalizeBaseUrl("")).toBe("/");
    expect(normalizeBaseUrl("   ")).toBe("/");
    expect(normalizeBaseUrl("/")).toBe("/");
    expect(normalizeBaseUrl("///")).toBe("/");
  });

  it("ensures both leading and trailing slashes for single-segment repository subpaths", () => {
    expect(normalizeBaseUrl("/grimoire-ai")).toBe("/grimoire-ai/");
    expect(normalizeBaseUrl("/grimoire-ai/")).toBe("/grimoire-ai/");
    expect(normalizeBaseUrl("grimoire-ai")).toBe("/grimoire-ai/");
    expect(normalizeBaseUrl("grimoire-ai/")).toBe("/grimoire-ai/");
    expect(normalizeBaseUrl("  /grimoire-ai  ")).toBe("/grimoire-ai/");
  });

  it("normalizes nested subpaths and collapses repeated slashes", () => {
    expect(normalizeBaseUrl("/org/grimoire-ai")).toBe("/org/grimoire-ai/");
    expect(normalizeBaseUrl("org/grimoire-ai/")).toBe("/org/grimoire-ai/");
    expect(normalizeBaseUrl("///grimoire-ai///")).toBe("/grimoire-ai/");
    expect(normalizeBaseUrl("/org//grimoire-ai///")).toBe("/org/grimoire-ai/");
  });

  it("re-exports the single source of truth from shared/base-url.ts", () => {
    expect(normalizeBaseUrl).toBe(sharedNormalizeBaseUrl);
  });
});
