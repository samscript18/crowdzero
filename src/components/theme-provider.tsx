"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Moon, Sun } from "lucide-react";
type Theme = "light" | "dark";
const Context = createContext<{
  theme: Theme;
  ready: boolean;
  toggle: () => void;
} | null>(null);
const key = "crowdzero:theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Keep the first client render identical to the server render.
  const [theme, setTheme] = useState<Theme>("light");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function saved() {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    }
    function apply() {
      const stored = saved();
      const next =
        stored === "light" || stored === "dark"
          ? stored
          : media.matches
            ? "dark"
            : "light";
      document.documentElement.dataset.theme = next;
      setTheme(next);
    }
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) apply();
    }
    apply();
    setReady(true);
    media.addEventListener("change", apply);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", apply);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(key, next);
    } catch {
      /* Theme still works when storage is unavailable. */
    }
    document.documentElement.dataset.theme = next;
    setTheme(next);
  }
  return (
    <Context.Provider value={{ theme, ready, toggle }}>
      {children}
    </Context.Provider>
  );
}
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const context = useContext(Context);
  if (!context) throw Error("ThemeProvider is required");
  const { theme, ready, toggle } = context;
  const label = `Switch to ${theme === "dark" ? "light" : "dark"} mode`;
  return (
    <button
      type="button"
      className={`theme-toggle ${compact ? "theme-toggle-compact" : ""}`}
      onClick={toggle}
      disabled={!ready}
      aria-label={label}
      title={label}
    >
      {theme === "dark" ? (
        <Sun size={16} aria-hidden="true" />
      ) : (
        <Moon size={16} aria-hidden="true" />
      )}
      {!compact && <span>{theme === "dark" ? "Light" : "Dark"}</span>}
    </button>
  );
}
