"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";

export type Theme = "dark" | "light";
const KEY = "renovai-theme";

/** Runs before first paint (inlined in the root layout) so the saved theme never flashes. Default: dark. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}`;

const listeners = new Set<() => void>();
const read = (): Theme => (typeof document !== "undefined" && document.documentElement.dataset.theme === "light" ? "light" : "dark");
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => { listeners.delete(cb); obs.disconnect(); };
};

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, read, () => "dark" as Theme);
  const set = (t: Theme) => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(KEY, t); } catch { /* storage unavailable: the choice just won't persist */ }
    listeners.forEach((l) => l());
  };
  return [theme, set];
}

/** Dark / light switch. Two-segment pill so both options are visible at once. */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  const opt = (t: Theme, Icon: typeof Sun, label: string) => (
    <button type="button" role="radio" aria-checked={theme === t} aria-label={label} title={label} onClick={() => setTheme(t)}
      className={cn("grid h-7 w-8 place-items-center rounded-full transition-colors", theme === t ? "btn-glow text-on-brand shadow-sm" : "text-slate-500 hover:text-ink")}>
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
  return (
    <div role="radiogroup" aria-label="מצב תצוגה" data-testid="theme-toggle" className={cn("inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-surface/70 p-0.5", className)}>
      {opt("light", Sun, "מצב בהיר")}
      {opt("dark", Moon, "מצב כהה")}
    </div>
  );
}
