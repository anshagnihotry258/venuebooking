import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Moon, Palette, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Theme = "light" | "dark" | "emerald";

const THEME_ORDER: Theme[] = ["light", "dark", "emerald"];
const STORAGE_KEY = "pec-roombooking-theme";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeClasses(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark" || theme === "emerald");
  root.classList.toggle("theme-emerald", theme === "emerald");
}

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark" || stored === "emerald") return stored;
  return "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const initial = getInitialTheme();
    setThemeState(initial);
    applyThemeClasses(initial);
  }, []);

  function setTheme(next: Theme) {
    setThemeState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, next);
      applyThemeClasses(next);
    }
  }

  function toggleTheme() {
    const idx = THEME_ORDER.indexOf(theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length] ?? "light";
    setTheme(next);
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}

const THEME_META: Record<Theme, { label: string; nextLabel: string }> = {
  light: { label: "Default", nextLabel: "Dark mode" },
  dark: { label: "Dark", nextLabel: "Graphite Emerald" },
  emerald: { label: "Graphite Emerald", nextLabel: "Default" },
};

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const meta = THEME_META[theme];
  const tip = `Theme: ${meta.label} — Click for ${meta.nextLabel}`;

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      onClick={toggleTheme}
      className={className}
      aria-label={tip}
      title={tip}
    >
      {theme === "light" ? (
        <Moon className="size-4" />
      ) : theme === "dark" ? (
        <Palette className="size-4" />
      ) : (
        <Sun className="size-4" />
      )}
    </Button>
  );
}
