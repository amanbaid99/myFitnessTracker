"use client";

import { track } from "@/lib/analytics";
import { useState, useSyncExternalStore } from "react";
import { Check } from "lucide-react";
import { ACCENTS, APPEARANCES, applyTheme, BASES, isLightBase, resolveTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const LIGHT_QUERY = "(prefers-color-scheme: light)";
function subscribeScheme(onChange: () => void) {
  const m = window.matchMedia(LIGHT_QUERY);
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
}

/** Settings: background (match phone, dark or light) and one of five accent colours. Applies at once. */
export function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const phoneLight = useSyncExternalStore(subscribeScheme, () => window.matchMedia(LIGHT_QUERY).matches, () => false);
  const shown = resolveTheme(theme, phoneLight ? "light" : "dark").base;

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next);
    track("theme_changed", { base: next.base, accent: next.accent });
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium" id="base-label">
          Background
        </p>
        <div role="radiogroup" aria-labelledby="base-label" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] gap-2">
          {APPEARANCES.map((b) => {
            const on = theme.base === b.key;
            return (
              <button
                key={b.key}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose({ ...theme, base: b.key })}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border bg-card text-sm",
                  on && "border-primary ring-1 ring-primary",
                )}
              >
                <span className="size-6 rounded-full border border-black/15" style={{ background: swatch(b.key) }} aria-hidden />
                {b.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium" id="accent-label">
          Accent colour
        </p>
        <div role="radiogroup" aria-labelledby="accent-label" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,3rem),1fr))] gap-3">
          {ACCENTS.map((a) => {
            const on = theme.accent === a.key;
            const shade = isLightBase(shown) ? a.light : a.dark;
            return (
              <button
                key={a.key}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={a.label}
                title={a.label}
                onClick={() => choose({ ...theme, accent: a.key })}
                className={cn(
                  "mx-auto flex size-11 items-center justify-center rounded-full ring-offset-2 ring-offset-background",
                  on && "ring-2 ring-foreground",
                )}
                style={{ background: shade }}
              >
                {on && <Check className={cn("size-5", isLightBase(shown) ? "text-white" : "text-black")} aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Saved on this device. Match phone follows your phone&apos;s light or dark setting. On iPhone, close and reopen the installed app to update the status bar colour.
      </p>
    </div>
  );
}

/** Half dark, half light for Match phone; the base colour otherwise. */
function swatch(key: Theme["base"]): string {
  const [dark, light] = [BASES[0].swatch, BASES[1].swatch];
  if (key === "system") return `linear-gradient(135deg, ${dark} 50%, ${light} 50%)`;
  return BASES.find((b) => b.key === key)!.swatch;
}
