import { describe, expect, it } from "vitest";
import {
  parseCatalogUrl,
  serializeCatalogUrl,
  type CatalogUrlState,
} from "../app/domain/url-codec";

describe("url-codec — parseCatalogUrl & serializeCatalogUrl", () => {
  it("round-trips query, category, multiple tags, and #f.<name> fields cleanly", () => {
    const original: CatalogUrlState = {
      query: "cause racine éàü",
      categoryId: "debug",
      tagIds: ["essentiel", "sans-modif"],
      fields: {
        cible: "src/app.ts",
        contexte_extra: "ligne 42 & valeur=100% #hash",
      },
    };

    const serialized = serializeCatalogUrl(original);

    expect(serialized.search).toContain("q=");
    expect(serialized.search).toContain("category=debug");
    expect(serialized.search).toContain("tag=essentiel");
    expect(serialized.search).toContain("tag=sans-modif");
    // Fields MUST NEVER appear in query string
    expect(serialized.search).not.toContain("f.cible");
    expect(serialized.search).not.toContain("src%2Fapp.ts");
    // Fields MUST live exclusively in hash fragment
    expect(serialized.hash.startsWith("#")).toBe(true);
    expect(serialized.hash).toContain("f.cible=");
    expect(serialized.hash).toContain("f.contexte_extra=");

    const parsed = parseCatalogUrl(serialized.full);
    expect(parsed).toEqual(original);
  });

  it("ignores any f.<name> parameters placed in the query string (hash-only security invariant)", () => {
    const parsed = parseCatalogUrl(
      "?q=debug&f.secret=leaked_token&f.cible=from_query#f.cible=from_hash",
    );

    expect(parsed.query).toBe("debug");
    expect(parsed.fields).toEqual({
      cible: "from_hash",
    });
    expect("secret" in parsed.fields).toBe(false);
  });

  it("supports comma-separated and repeated tag params, deduplicating them", () => {
    const parsed = parseCatalogUrl(
      "?tag=essentiel,sans-modif&tag=essentiel&tag=session-neuve",
    );

    expect(parsed.tagIds).toEqual(["essentiel", "sans-modif", "session-neuve"]);
  });

  it("rejects invalid field names, prototype pollution keys, and unsafe category/tag slugs", () => {
    const parsed = parseCatalogUrl(
      "?category=../etc/passwd&tag=essentiel&tag=<script>&tag=bad%20slug#f.__proto__=polluted&f.constructor=bad&f.UPPER=no&f.1digit=no&f.valid_name-1=ok",
    );

    expect(parsed.categoryId).toBeNull();
    expect(parsed.tagIds).toEqual(["essentiel"]);
    expect(parsed.fields).toEqual({
      "valid_name-1": "ok",
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("handles empty inputs, malformed percent-encoding, and omits empty values on serialization", () => {
    expect(parseCatalogUrl("")).toEqual({
      query: "",
      categoryId: null,
      tagIds: [],
      fields: {},
    });

    const malformed = parseCatalogUrl("?q=%E0%A4%A&category=debug#f.cible=%ZZ");
    expect(malformed.categoryId).toBe("debug");
    expect(typeof malformed.query).toBe("string");

    const emptySerialized = serializeCatalogUrl({
      query: "   ",
      categoryId: null,
      tagIds: [],
      fields: {
        cible: "   ",
        INVALID: "ignored",
      },
    });
    expect(emptySerialized).toEqual({ search: "", hash: "", full: "" });
  });

  it("accepts full URLs or separate { search, hash } objects", () => {
    const fromFullUrl = parseCatalogUrl(
      "https://example.github.io/grimoire-ai/prompts/debug?q=bug&category=debug#f.fichier=index.ts",
    );
    expect(fromFullUrl).toEqual({
      query: "bug",
      categoryId: "debug",
      tagIds: [],
      fields: { fichier: "index.ts" },
    });

    const fromParts = parseCatalogUrl({
      search: "?q=handoff&tag=session-neuve",
      hash: "#f.nom_note=session-1",
    });
    expect(fromParts).toEqual({
      query: "handoff",
      categoryId: null,
      tagIds: ["session-neuve"],
      fields: { nom_note: "session-1" },
    });
  });
});
