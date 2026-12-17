/**
 * Appearance: a base (dark, light, or "system" to match the phone) and one
 * of five accent colours.
 * Kept per device in a cookie, so the server renders the right colours on
 * the first paint (no flash). The colours themselves live in globals.css,
 * keyed on data-base and data-accent on <html>.
 */

export const BASES = [
  { key: "dark", label: "Dark", swatch: "#0c0c0d", themeColor: "#0c0c0d" },
  { key: "light", label: "Light", swatch: "#f7f7f5", themeColor: "#f7f7f5" },
] as const;

/** Each accent: the bright shade used on dark, the deeper one on light. */
export const ACCENTS = [
  { key: "yellow", label: "Yellow", dark: "#f2d24b", light: "#806200" },
  { key: "orange", label: "Orange", dark: "#ff9a3c", light: "#ac4f08" },
  { key: "coral", label: "Coral", dark: "#ff6b5e", light: "#c0392b" },
  { key: "blue", label: "Blue", dark: "#6aa8ff", light: "#1d4ed8" },
  { key: "green", label: "Green", dark: "#6fd67a", light: "#147a3a" },
] as const;

/**
 * Accents removed on 2026-12-01 (Aman: fewer, to suit black and white),
 * mapped to the nearest kept one so a saved choice changes as little as possible.
 */
const RETIRED_ACCENTS: Record<string, Accent> = { pink: "coral", purple: "blue", cyan: "blue", teal: "green", lime: "green" };

export type Base = (typeof BASES)[number]["key"];
export type Accent = (typeof ACCENTS)[number]["key"];
/** What the person chose: a fixed base, or "system" to follow the phone. */
export type Appearance = Base | "system";
export interface Theme {
  base: Appearance;
  accent: Accent;
}
/** A theme with "system" worked out to dark or light, for colours. */
export interface ResolvedTheme {
  base: Base;
  accent: Accent;
}

/** The choices in Settings, in order: match the phone, then the fixed bases. */
export const APPEARANCES: { key: Appearance; label: string }[] = [
  { key: "system", label: "Match phone" },
  ...BASES.map((b) => ({ key: b.key, label: b.label })),
];

// Dark unless the person chose otherwise on this device (Aman, 2026-12-01;
// light was the default from 2026-11-03). New accounts get "system" at sign
// up instead (Aman, 2026-12-17), so people who never chose keep dark.
export const DEFAULT_THEME = { base: "dark", accent: "yellow" } as const satisfies ResolvedTheme;
export const NEW_ACCOUNT_THEME: Theme = { base: "system", accent: "yellow" };
export const THEME_COOKIE = "wt-theme";
/** The base "system" last worked out to on this device, so the server's first paint matches. */
export const BASE_HINT_COOKIE = "wt-base";
const ONE_YEAR_SEC = 60 * 60 * 24 * 365;

/** "light.blue" from the cookie; anything unknown falls back to the default. Pure. */
export function parseTheme(value: string | undefined | null): Theme {
  const [rawBase, rawAccent] = (value ?? "").split(".");
  const accent = RETIRED_ACCENTS[rawAccent] ?? rawAccent;
  // Beige was removed on 2026-12-01; people who chose it get the light base,
  // its closest match, rather than being switched to dark.
  const base = rawBase === "beige" ? "light" : rawBase;
  return {
    base: APPEARANCES.some((b) => b.key === base) ? (base as Appearance) : DEFAULT_THEME.base,
    accent: ACCENTS.some((a) => a.key === accent) ? (accent as Accent) : DEFAULT_THEME.accent,
  };
}

/** "system" becomes the hinted base (dark when unknown); fixed bases stay. Pure. */
export function resolveTheme(t: Theme, hint?: string | null): ResolvedTheme {
  if (t.base !== "system") return { base: t.base, accent: t.accent };
  return { base: hint === "light" ? "light" : "dark", accent: t.accent };
}

export function themeCookieValue(t: Theme): string {
  return `${t.base}.${t.accent}`;
}

export function isLightBase(base: Base): boolean {
  return base !== "dark";
}

/** The browser and status bar colour for a base. */
export function themeColor(base: Base): string {
  return BASES.find((b) => b.key === base)!.themeColor;
}

/** Applies a theme at once in the browser and remembers it on this device. */
export function applyTheme(t: Theme): void {
  document.cookie = `${THEME_COOKIE}=${themeCookieValue(t)}; path=/; max-age=${ONE_YEAR_SEC}; samesite=lax`;
  document.documentElement.dataset.accent = t.accent;
  const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
  paintBase(resolveTheme(t, prefersLight ? "light" : "dark").base);
}

/** At sign up: match the phone unless this device already has a chosen theme. */
export function adoptNewAccountTheme(): void {
  if (new RegExp(`(?:^|; )${THEME_COOKIE}=`).test(document.cookie)) return;
  applyTheme(NEW_ACCOUNT_THEME);
}

function paintBase(base: Base): void {
  const html = document.documentElement;
  html.dataset.base = base;
  html.classList.toggle("dark", base === "dark");
  html.style.colorScheme = isLightBase(base) ? "light" : "dark";
  html.style.backgroundColor = themeColor(base);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", themeColor(base)));
  document.cookie = `${BASE_HINT_COOKIE}=${base}; path=/; max-age=${ONE_YEAR_SEC}; samesite=lax`;
}

/**
 * Runs in <head> before the first paint (app/layout.tsx). When the choice is
 * "system", it sets the base from the phone's setting and follows changes
 * while the app is open; for a fixed base it does nothing.
 */
export const SYSTEM_THEME_SCRIPT = `(function(){try{var m=matchMedia("(prefers-color-scheme: light)");function s(){if(!/(?:^|; )${THEME_COOKIE}=system\\./.test(document.cookie))return;var b=m.matches?"light":"dark",h=document.documentElement,c=b==="light"?"${BASES[1].themeColor}":"${BASES[0].themeColor}";h.dataset.base=b;h.classList.toggle("dark",b==="dark");h.style.colorScheme=b;h.style.backgroundColor=c;document.querySelectorAll('meta[name="theme-color"]').forEach(function(x){x.setAttribute("content",c)});document.cookie="${BASE_HINT_COOKIE}="+b+"; path=/; max-age=${ONE_YEAR_SEC}; samesite=lax"}s();m.addEventListener("change",s)}catch(e){}})();`;
