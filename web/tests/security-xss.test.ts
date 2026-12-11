import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createCatalogEngine } from "../app/application/catalog-engine";
import { CATALOG_SCHEMA_VERSION } from "../app/domain/catalog-schema";
import { parseCatalogUrl, serializeCatalogUrl } from "../app/domain/url-codec";
import { createInMemoryArtifactStore } from "../app/infrastructure/artifact-store";
import { tokenizePromptContent } from "../app/utils/fields";

const APP_DIR = resolve(
  fileURLToPath(new URL("../app", import.meta.url)),
);

const SOURCE_EXTENSIONS = new Set([".vue", ".ts", ".js", ".mjs"]);

const FORBIDDEN_SINKS: ReadonlyArray<{ readonly label: string; readonly pattern: RegExp }> = [
  { label: "v-html", pattern: /\bv-html\b/ },
  { label: "innerHTML", pattern: /\binnerHTML\b/ },
  { label: "outerHTML", pattern: /\bouterHTML\b/ },
  { label: "document.write", pattern: /\bdocument\.write\s*\(/ },
  { label: "eval(", pattern: /\beval\s*\(/ },
  { label: "new Function(", pattern: /\bnew\s+Function\s*\(/ },
];

const XSS_PAYLOADS = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "javascript:alert(1)",
] as const;

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && SOURCE_EXTENSIONS.has(extname(entry.name))) {
      files.push(fullPath);
    }
  }
  return files;
}

function createTestEngine() {
  const buildId = "sec-audit-build";
  const indexFile = "catalog-index.sec000000001.json";
  const bucketFile = "chunks/bucket-0.sec000000001.json";

  const store = createInMemoryArtifactStore({
    manifest: {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      buildId,
      promptCount: 1,
      indexFile,
      bucketCount: 1,
      buckets: [{ bucketId: 0, file: bucketFile, count: 1 }],
    },
    index: {
      schemaVersion: CATALOG_SCHEMA_VERSION,
      buildId,
      categories: [{ id: "decouverte", label: "Découverte", order: 1 }],
      tags: [{ id: "architecture", label: "Architecture" }],
      prompts: [
        {
          id: "alpha-prompt",
          title: "Alpha Prompt",
          categoryIdx: 0,
          usageNote: "Test prompt for security audit.",
          tagIdxs: [0],
          contextTags: ["security"],
          fields: ["sujet", "url", "constructor", "toString"],
          bucketId: 0,
          searchText: "alpha prompt test prompt for security audit security",
        },
      ],
    },
    buckets: new Map([
      [
        bucketFile,
        {
          schemaVersion: CATALOG_SCHEMA_VERSION,
          buildId,
          bucketId: 0,
          documents: [
            {
              id: "alpha-prompt",
              rawContent:
                "Analyse {{sujet}} et {{url}} puis {{constructor}} et {{prototype}}.",
              previewText:
                "Analyse {{sujet}} et {{url}} puis {{constructor}} et {{prototype}}.",
              isTruncated: false,
            },
          ],
        },
      ],
    ]),
  });

  return {
    engine: createCatalogEngine({ store }),
    getBucketLoads: () => store.stats.bucketLoads,
  };
}

describe("Security audit — static source scan (web/app/**)", () => {
  it("contains zero dangerous DOM injection or dynamic code execution sinks", () => {
    const sourceFiles = collectSourceFiles(APP_DIR);
    expect(sourceFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, "utf8");
      const relPath = relative(APP_DIR, filePath);
      for (const sink of FORBIDDEN_SINKS) {
        if (sink.pattern.test(content)) {
          violations.push(`${relPath}: forbidden "${sink.label}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

describe("Security audit — XSS & prototype pollution in Fields (prepareCopy & tokenizePromptContent)", () => {
  it("keeps XSS payloads strictly as inert plain text in prepareCopy and tokenizePromptContent", () => {
    const { engine } = createTestEngine();
    const doc = {
      rawContent: "Sujet: {{sujet}}\nLien: {{lien}}\nImg: {{image}}",
    };

    const fieldValues = {
      sujet: XSS_PAYLOADS[0],
      lien: XSS_PAYLOADS[2],
      image: XSS_PAYLOADS[1],
    };

    const prepared = engine.prepareCopy(doc, fieldValues);
    expect(prepared.text).toBe(
      `Sujet: ${XSS_PAYLOADS[0]}\nLien: ${XSS_PAYLOADS[2]}\nImg: ${XSS_PAYLOADS[1]}`,
    );
    expect(prepared.unfilledFields).toEqual([]);

    const segments = tokenizePromptContent(doc.rawContent, fieldValues);
    const fieldSegments = segments.filter((seg) => seg.kind === "field");
    expect(fieldSegments).toHaveLength(3);
    expect(fieldSegments[0]).toMatchObject({
      kind: "field",
      name: "sujet",
      display: XSS_PAYLOADS[0],
      isFilled: true,
    });
    expect(fieldSegments[1]).toMatchObject({
      kind: "field",
      name: "lien",
      display: XSS_PAYLOADS[2],
      isFilled: true,
    });
    expect(fieldSegments[2]).toMatchObject({
      kind: "field",
      name: "image",
      display: XSS_PAYLOADS[1],
      isFilled: true,
    });
  });

  it("does not leak Object.prototype properties or pollute prototypes on prototype-pollution payloads", () => {
    const { engine } = createTestEngine();
    const doc = {
      rawContent: "Check {{constructor}} {{prototype}} {{toString}} {{sujet}}",
    };

    const hostilePayload = JSON.parse(
      '{"__proto__":{"polluted":"yes"},"sujet":"safe"}',
    ) as Record<string, string>;

    const prepared = engine.prepareCopy(doc, hostilePayload);
    expect(prepared.text).toBe(
      "Check {{constructor}} {{prototype}} {{toString}} safe",
    );
    expect(prepared.unfilledFields).toEqual(["constructor", "prototype"]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("Security audit — URL codec XSS & prototype pollution hardening", () => {
  it("rejects XSS and prototype-pollution payloads in category, tag, and #f.<name> keys", () => {
    const hostileUrl = [
      `?q=${encodeURIComponent(XSS_PAYLOADS[0])}`,
      `&category=${encodeURIComponent(XSS_PAYLOADS[1])}`,
      `&tag=${encodeURIComponent(XSS_PAYLOADS[2])},../etc/passwd,__proto__,constructor,prototype,valid-tag`,
      `&f.sujet=${encodeURIComponent("leaked-from-query")}`,
      `#f.__proto__=polluted`,
      `&f.constructor=polluted`,
      `&f.prototype=polluted`,
      `&f.sujet=${encodeURIComponent(XSS_PAYLOADS[0])}`,
      `&f.lien=${encodeURIComponent(XSS_PAYLOADS[2])}`,
      `&f.img=${encodeURIComponent(XSS_PAYLOADS[1])}`,
    ].join("");

    const parsed = parseCatalogUrl(hostileUrl);

    expect(parsed.query).toBe(XSS_PAYLOADS[0]);
    expect(parsed.categoryId).toBeNull();
    expect(parsed.tagIds).toEqual(["valid-tag"]);
    expect(Object.keys(parsed.fields).sort()).toEqual(["img", "lien", "sujet"]);
    expect(parsed.fields.sujet).toBe(XSS_PAYLOADS[0]);
    expect(parsed.fields.lien).toBe(XSS_PAYLOADS[2]);
    expect(parsed.fields.img).toBe(XSS_PAYLOADS[1]);
    expect(Object.prototype.hasOwnProperty.call(parsed.fields, "__proto__")).toBe(
      false,
    );
    expect(
      Object.prototype.hasOwnProperty.call(parsed.fields, "constructor"),
    ).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed.fields, "prototype")).toBe(
      false,
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("rejects prototype-pollution slugs in category and serializes XSS payloads safely percent-encoded", () => {
    expect(parseCatalogUrl("?category=__proto__").categoryId).toBeNull();
    expect(parseCatalogUrl("?category=constructor").categoryId).toBeNull();
    expect(parseCatalogUrl("?category=prototype").categoryId).toBeNull();

    const serialized = serializeCatalogUrl({
      query: XSS_PAYLOADS[0],
      categoryId: "constructor",
      tagIds: ["__proto__", "prototype", "<script>", "valid-tag"],
      fields: {
        constructor: "evil",
        prototype: "evil",
        sujet: XSS_PAYLOADS[1],
      },
    });

    expect(serialized.search).not.toContain("<script>");
    expect(serialized.search).not.toContain("constructor");
    expect(serialized.search).not.toContain("prototype");
    expect(serialized.search).not.toContain("__proto__");
    expect(serialized.search).toContain("tag=valid-tag");
    expect(serialized.hash).not.toContain("constructor");
    expect(serialized.hash).not.toContain("prototype");
    expect(serialized.hash).not.toContain("<img");
    expect(serialized.hash).toContain("f.sujet=");
  });
});

describe("Security audit — CatalogEngine.getPrompt route ID hardening", () => {
  it("rejects malformed, path-traversal, draft, XSS, and prototype-pollution IDs without loading buckets", async () => {
    const { engine, getBucketLoads } = createTestEngine();

    const invalidIds = [
      "",
      "../config",
      "..%2Fconfig",
      "../../etc/passwd",
      "_template",
      "_draft",
      "<script>alert(1)</script>",
      "<img src=x onerror=alert(1)>",
      "javascript:alert(1)",
      "a/b",
      "a\\b",
      "a?b=c",
      "a#b",
      "__proto__",
      "constructor",
      "prototype",
    ];

    for (const id of invalidIds) {
      const result = await engine.getPrompt(id);
      expect(result, `Expected null for invalid ID "${id}"`).toBeNull();
    }

    expect(getBucketLoads()).toBe(0);

    // Valid published prompt still resolves cleanly
    const valid = await engine.getPrompt("alpha-prompt");
    expect(valid?.id).toBe("alpha-prompt");
    expect(getBucketLoads()).toBe(1);
  });
});
