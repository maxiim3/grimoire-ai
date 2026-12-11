import { describe, expect, it } from "vitest";
import {
  clampSelectedIndex,
  computeNextSelectedIndex,
  formatUnfilledFieldsNotice,
  resolveCatalogKeyAction,
  resolvePromptActivation,
  shouldTriggerSearchShortcut,
} from "../app/utils/keyboard-nav";

describe("keyboard-nav", () => {
  describe("shouldTriggerSearchShortcut", () => {
    it("triggers on '/' outside editable targets", () => {
      expect(
        shouldTriggerSearchShortcut({
          key: "/",
          target: { tagName: "BODY" },
        }),
      ).toBe(true);
    });

    it("ignores '/' inside editable targets", () => {
      expect(
        shouldTriggerSearchShortcut({
          key: "/",
          target: { tagName: "INPUT" },
        }),
      ).toBe(false);
      expect(
        shouldTriggerSearchShortcut({
          key: "/",
          target: { tagName: "TEXTAREA" },
        }),
      ).toBe(false);
      expect(
        shouldTriggerSearchShortcut({
          key: "/",
          target: { tagName: "DIV", isContentEditable: true },
        }),
      ).toBe(false);
    });

    it("triggers on Cmd+K or Ctrl+K even inside an input", () => {
      expect(
        shouldTriggerSearchShortcut({
          key: "k",
          metaKey: true,
          target: { tagName: "INPUT" },
        }),
      ).toBe(true);
      expect(
        shouldTriggerSearchShortcut({
          key: "K",
          ctrlKey: true,
          target: { tagName: "BODY" },
        }),
      ).toBe(true);
    });

    it("ignores prevented or Alt-modified shortcuts", () => {
      expect(
        shouldTriggerSearchShortcut({
          key: "k",
          metaKey: true,
          altKey: true,
          target: { tagName: "BODY" },
        }),
      ).toBe(false);
      expect(
        shouldTriggerSearchShortcut({
          key: "k",
          metaKey: true,
          defaultPrevented: true,
          target: { tagName: "BODY" },
        }),
      ).toBe(false);
    });
  });

  describe("computeNextSelectedIndex & clampSelectedIndex", () => {
    it("returns -1 when list is empty", () => {
      expect(computeNextSelectedIndex(-1, 0, "next")).toBe(-1);
      expect(computeNextSelectedIndex(0, 0, "prev")).toBe(-1);
      expect(clampSelectedIndex(2, 0)).toBe(-1);
    });

    it("selects first on next and last on prev when nothing is selected", () => {
      expect(computeNextSelectedIndex(-1, 5, "next")).toBe(0);
      expect(computeNextSelectedIndex(-1, 5, "prev")).toBe(4);
    });

    it("clamps navigation within [0, itemCount - 1]", () => {
      expect(computeNextSelectedIndex(0, 3, "next")).toBe(1);
      expect(computeNextSelectedIndex(2, 3, "next")).toBe(2);
      expect(computeNextSelectedIndex(2, 3, "prev")).toBe(1);
      expect(computeNextSelectedIndex(0, 3, "prev")).toBe(0);
    });

    it("clamps stale selection when filtered list shrinks", () => {
      expect(clampSelectedIndex(5, 3)).toBe(2);
      expect(clampSelectedIndex(1, 3)).toBe(1);
      expect(clampSelectedIndex(-1, 3)).toBe(-1);
    });
  });

  describe("resolveCatalogKeyAction", () => {
    it("prioritizes closing drawer on Escape and ignores other keys while drawer is open", () => {
      expect(
        resolveCatalogKeyAction(
          { key: "Escape", target: { tagName: "INPUT" } },
          {
            itemCount: 10,
            selectedIndex: 0,
            isDrawerOpen: true,
            query: "debug",
            isSearchFocused: false,
          },
        ),
      ).toEqual({ type: "close-drawer" });

      expect(
        resolveCatalogKeyAction(
          { key: "ArrowDown", target: { tagName: "BODY" } },
          {
            itemCount: 10,
            selectedIndex: 0,
            isDrawerOpen: true,
            query: "",
            isSearchFocused: false,
          },
        ),
      ).toEqual({ type: "none" });
    });

    it("handles Escape cascade: clear query -> blur search -> clear selection", () => {
      expect(
        resolveCatalogKeyAction(
          { key: "Escape", target: { tagName: "INPUT" } },
          {
            itemCount: 5,
            selectedIndex: 1,
            isDrawerOpen: false,
            query: "pr",
            isSearchFocused: true,
          },
        ),
      ).toEqual({ type: "clear-query" });

      expect(
        resolveCatalogKeyAction(
          { key: "Escape", target: { tagName: "INPUT" } },
          {
            itemCount: 5,
            selectedIndex: 1,
            isDrawerOpen: false,
            query: "",
            isSearchFocused: true,
          },
        ),
      ).toEqual({ type: "blur-search" });

      expect(
        resolveCatalogKeyAction(
          { key: "Escape", target: { tagName: "BODY" } },
          {
            itemCount: 5,
            selectedIndex: 1,
            isDrawerOpen: false,
            query: "",
            isSearchFocused: false,
          },
        ),
      ).toEqual({ type: "clear-selection" });
    });

    it("navigates with ArrowDown/ArrowUp even when search input is focused", () => {
      expect(
        resolveCatalogKeyAction(
          { key: "ArrowDown", target: { tagName: "INPUT" } },
          {
            itemCount: 5,
            selectedIndex: -1,
            isDrawerOpen: false,
            query: "bug",
            isSearchFocused: true,
          },
        ),
      ).toEqual({ type: "select", index: 0 });

      expect(
        resolveCatalogKeyAction(
          { key: "ArrowUp", target: { tagName: "BODY" } },
          {
            itemCount: 5,
            selectedIndex: 2,
            isDrawerOpen: false,
            query: "",
            isSearchFocused: false,
          },
        ),
      ).toEqual({ type: "select", index: 1 });
    });

    it("activates selected Prompt on Enter when search is focused or target is non-interactive", () => {
      expect(
        resolveCatalogKeyAction(
          { key: "Enter", target: { tagName: "INPUT" } },
          {
            itemCount: 5,
            selectedIndex: 2,
            isDrawerOpen: false,
            query: "bug",
            isSearchFocused: true,
          },
        ),
      ).toEqual({ type: "activate-selected", index: 2 });

      expect(
        resolveCatalogKeyAction(
          { key: "Enter", target: { tagName: "BUTTON" } },
          {
            itemCount: 5,
            selectedIndex: 2,
            isDrawerOpen: false,
            query: "",
            isSearchFocused: false,
          },
        ),
      ).toEqual({ type: "none" });
    });
  });

  describe("resolvePromptActivation", () => {
    it("opens drawer when Prompt has Fields and copies directly otherwise", () => {
      expect(resolvePromptActivation({ fields: ["fichier", "erreur"] })).toBe(
        "open-drawer",
      );
      expect(resolvePromptActivation({ fields: [] })).toBe("copy-direct");
    });
  });

  describe("formatUnfilledFieldsNotice", () => {
    it("formats singular and plural unfilled Field counts and returns null for 0", () => {
      expect(formatUnfilledFieldsNotice(0)).toBeNull();
      expect(formatUnfilledFieldsNotice(1)).toBe("1 Field brut conservé");
      expect(formatUnfilledFieldsNotice(3)).toBe("3 Fields bruts conservés");
    });
  });
});
