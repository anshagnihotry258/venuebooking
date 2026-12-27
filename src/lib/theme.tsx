import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Boxes, Check, Contrast, Landmark, Moon, Palette, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { Leaf } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type Theme =
  | "light"
  | "editorial"
  | "contrast"
  | "contrast-dark"
  | "neobrutal"
  | "dark"
  | "emerald"
  | "emerald-light"
  | "glass"
  | "ocean";

const THEME_ORDER: Theme[] = [
  "light",
  "editorial",
  "contrast",
  "contrast-dark",
  "neobrutal",
  "dark",
  "emerald",
  "emerald-light",
  "glass",
  "ocean",
];
const VALID_THEMES: readonly Theme[] = THEME_ORDER;
const STORAGE_KEY = "pec-roombooking-theme";

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeClasses(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark" || theme === "emerald-light");
  root.classList.toggle("theme-emerald", theme === "emerald");
  root.classList.toggle("theme-emerald-light", theme === "emerald-light");
  root.classList.toggle("theme-glass", theme === "glass");
  root.classList.toggle("theme-editorial", theme === "editorial");
  root.classList.toggle("theme-contrast", theme === "contrast");
  root.classList.toggle("theme-contrast-dark", theme === "contrast-dark");
  root.classList.toggle("theme-neobrutal", theme === "neobrutal");
  root.classList.toggle("theme-ocean", theme === "ocean");
}

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored && (VALID_THEMES as readonly string[]).includes(stored)) {
    return stored as Theme;
  }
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

const THEMES: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Default", icon: Sun },
  { value: "editorial", label: "Institutional Editorial", icon: Landmark },
  { value: "contrast", label: "High Contrast", icon: Contrast },
  { value: "contrast-dark", label: "High Contrast Dark", icon: Moon },
  { value: "neobrutal", label: "Neobrutalism", icon: Boxes },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "emerald", label: "Graphite Emerald", icon: Palette },
  { value: "emerald-light", label: "Emerald Light", icon: Leaf },
  { value: "glass", label: "Glassmorphism", icon: Sparkles },
  { value: "ocean", label: "Ocean Blue", icon: Sun },
];

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const current = THEMES.find((item) => item.value === theme) ?? {
    value: "light" as const,
    label: "Default",
    icon: Sun,
  };
  const CurrentIcon = current.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className={className}
          aria-label={`Theme: ${current.label}. Change theme`}
          title={`Theme: ${current.label} — Change theme`}
        >
          <CurrentIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Appearance
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {THEMES.map((option) => {
          const Icon = option.icon;
          const active = option.value === theme;
          return (
            <DropdownMenuItem
              key={option.value}
              onSelect={() => setTheme(option.value)}
              className="cursor-pointer gap-2"
            >
              <Icon className="size-4 opacity-80" />
              <span className="flex-1">{option.label}</span>
              {active ? <Check className="size-4 text-primary" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
