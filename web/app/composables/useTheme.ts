import { onMounted } from "vue";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "grimoire-theme";

function applyThemeToDocument(mode: ThemeMode): void {
  if (!import.meta.client) {
    return;
  }
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark");
  root.dataset.theme = mode;
}

function readInitialClientTheme(): ThemeMode {
  if (!import.meta.client) {
    return "light";
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light") {
      return stored;
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
  if (document.documentElement.classList.contains("dark")) {
    return "dark";
  }
  if (
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

export function useTheme() {
  const theme = useState<ThemeMode>("grimoire-theme-mode", () => "light");

  function setTheme(next: ThemeMode): void {
    theme.value = next;
    applyThemeToDocument(next);
    if (import.meta.client) {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    }
  }

  function toggleTheme(): void {
    setTheme(theme.value === "dark" ? "light" : "dark");
  }

  onMounted(() => {
    const resolved = readInitialClientTheme();
    theme.value = resolved;
    applyThemeToDocument(resolved);
  });

  return {
    theme,
    setTheme,
    toggleTheme,
  };
}
