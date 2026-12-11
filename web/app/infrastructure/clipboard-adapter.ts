export interface ClipboardWriteResult {
  readonly ok: boolean;
  readonly error?: string;
}

export interface ClipboardPort {
  writeText(text: string): Promise<ClipboardWriteResult>;
}

export function createBrowserClipboardAdapter(): ClipboardPort {
  return {
    async writeText(text: string): Promise<ClipboardWriteResult> {
      try {
        if (
          typeof navigator !== "undefined" &&
          navigator.clipboard &&
          typeof navigator.clipboard.writeText === "function"
        ) {
          await navigator.clipboard.writeText(text);
          return { ok: true };
        }

        if (typeof document !== "undefined" && document.body) {
          const textarea = document.createElement("textarea");
          textarea.value = text;
          textarea.setAttribute("readonly", "");
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          const copied = document.execCommand("copy");
          document.body.removeChild(textarea);
          return copied
            ? { ok: true }
            : { ok: false, error: "Clipboard execCommand copy failed" };
        }

        return { ok: false, error: "Clipboard API unavailable" };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };
}

export interface InMemoryClipboardAdapter extends ClipboardPort {
  readonly lastCopied: string | null;
  readonly history: readonly string[];
  setFailNext(shouldFail: boolean, errorMessage?: string): void;
  setFailAlways(shouldFail: boolean, errorMessage?: string): void;
}

export function createInMemoryClipboardAdapter(): InMemoryClipboardAdapter {
  const history: string[] = [];
  let failNext = false;
  let failAlways = false;
  let nextErrorMessage = "Clipboard write failed";

  return {
    get lastCopied(): string | null {
      return history.length > 0 ? history[history.length - 1]! : null;
    },

    get history(): readonly string[] {
      return [...history];
    },

    setFailNext(shouldFail: boolean, errorMessage?: string): void {
      failNext = shouldFail;
      if (errorMessage) {
        nextErrorMessage = errorMessage;
      }
    },

    setFailAlways(shouldFail: boolean, errorMessage?: string): void {
      failAlways = shouldFail;
      if (errorMessage) {
        nextErrorMessage = errorMessage;
      }
    },

    async writeText(text: string): Promise<ClipboardWriteResult> {
      if (failAlways || failNext) {
        failNext = false;
        return { ok: false, error: nextErrorMessage };
      }
      history.push(text);
      return { ok: true };
    },
  };
}
