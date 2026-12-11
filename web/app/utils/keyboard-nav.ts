import {
  shouldFocusSearchOnKeydown,
  type KeyboardShortcutEventLike,
  type KeyboardShortcutTargetLike,
} from "./search";

export interface CatalogKeyboardContext {
  readonly itemCount: number;
  readonly selectedIndex: number;
  readonly isDrawerOpen: boolean;
  readonly query: string;
  readonly isSearchFocused: boolean;
}

export type CatalogKeyAction =
  | { readonly type: "none" }
  | { readonly type: "focus-search" }
  | { readonly type: "close-drawer" }
  | { readonly type: "clear-query" }
  | { readonly type: "blur-search" }
  | { readonly type: "clear-selection" }
  | { readonly type: "select"; readonly index: number }
  | { readonly type: "activate-selected"; readonly index: number };

export type PromptActivationAction = "open-drawer" | "copy-direct";

const INTERACTIVE_ENTER_TAGS = new Set([
  "A",
  "BUTTON",
  "SELECT",
  "TEXTAREA",
  "SUMMARY",
]);

function isInteractiveEnterTarget(
  target: KeyboardShortcutTargetLike | null,
): boolean {
  if (!target) {
    return false;
  }
  if (
    typeof target.tagName === "string" &&
    INTERACTIVE_ENTER_TAGS.has(target.tagName.toUpperCase())
  ) {
    return true;
  }
  if (
    typeof target.closest === "function" &&
    target.closest("a, button, summary, [role='button']")
  ) {
    return true;
  }
  return false;
}

export function shouldTriggerSearchShortcut(
  event: KeyboardShortcutEventLike,
): boolean {
  if (event.defaultPrevented || event.altKey) {
    return false;
  }

  if (
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === "k"
  ) {
    return true;
  }

  return shouldFocusSearchOnKeydown(event);
}

export function clampSelectedIndex(
  currentIndex: number,
  itemCount: number,
): number {
  if (itemCount <= 0 || currentIndex < 0) {
    return -1;
  }
  return Math.min(currentIndex, itemCount - 1);
}

export function computeNextSelectedIndex(
  currentIndex: number,
  itemCount: number,
  direction: "next" | "prev",
): number {
  if (itemCount <= 0) {
    return -1;
  }

  if (currentIndex < 0) {
    return direction === "next" ? 0 : itemCount - 1;
  }

  if (direction === "next") {
    return Math.min(currentIndex + 1, itemCount - 1);
  }

  return Math.max(currentIndex - 1, 0);
}

export function resolveCatalogKeyAction(
  event: KeyboardShortcutEventLike,
  context: CatalogKeyboardContext,
): CatalogKeyAction {
  if (event.defaultPrevented) {
    return { type: "none" };
  }

  if (context.isDrawerOpen) {
    if (event.key === "Escape") {
      return { type: "close-drawer" };
    }
    return { type: "none" };
  }

  if (shouldTriggerSearchShortcut(event)) {
    return { type: "focus-search" };
  }

  if (event.key === "Escape") {
    if (context.query.length > 0) {
      return { type: "clear-query" };
    }
    if (context.isSearchFocused) {
      return { type: "blur-search" };
    }
    if (context.selectedIndex >= 0) {
      return { type: "clear-selection" };
    }
    return { type: "none" };
  }

  if (
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    context.itemCount > 0
  ) {
    if (event.key === "ArrowDown") {
      return {
        type: "select",
        index: computeNextSelectedIndex(
          context.selectedIndex,
          context.itemCount,
          "next",
        ),
      };
    }

    if (event.key === "ArrowUp") {
      return {
        type: "select",
        index: computeNextSelectedIndex(
          context.selectedIndex,
          context.itemCount,
          "prev",
        ),
      };
    }

    if (event.key === "Enter" && context.selectedIndex >= 0) {
      if (context.isSearchFocused || !isInteractiveEnterTarget(event.target)) {
        return {
          type: "activate-selected",
          index: clampSelectedIndex(context.selectedIndex, context.itemCount),
        };
      }
    }
  }

  return { type: "none" };
}

export function resolvePromptActivation(prompt: {
  readonly fields: readonly string[];
}): PromptActivationAction {
  return prompt.fields.length > 0 ? "open-drawer" : "copy-direct";
}

export function formatUnfilledFieldsNotice(
  unfilledCount: number,
): string | null {
  if (unfilledCount <= 0) {
    return null;
  }
  if (unfilledCount === 1) {
    return "1 Field brut conservé";
  }
  return `${unfilledCount} Fields bruts conservés`;
}
