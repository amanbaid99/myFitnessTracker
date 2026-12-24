import { describe, expect, it } from "vitest";
import { ACCENTS, APPEARANCES, BASES, DEFAULT_THEME, NEW_ACCOUNT_THEME, parseTheme, resolveTheme, SYSTEM_THEME_SCRIPT, themeColor, themeCookieValue } from "./theme";

describe("theme", () => {
  it("has two bases and five accents", () => {
    expect(BASES.map((b) => b.key)).toEqual(["dark", "light"]);
    expect(ACCENTS.map((a) => a.key)).toEqual(["yellow", "orange", "coral", "blue", "green"]);
  });
  it("round-trips through the cookie and falls back on anything unknown", () => {
    expect(parseTheme(themeCookieValue({ base: "light", accent: "blue" }))).toEqual({ base: "light", accent: "blue" });
    expect(parseTheme(undefined)).toEqual(DEFAULT_THEME);
    expect(parseTheme("neon.blue")).toEqual({ base: "dark", accent: "blue" });
    expect(parseTheme(undefined).base).toBe("dark");
    expect(parseTheme("light.yellow").base).toBe("light");
    expect(parseTheme("light.rainbow")).toEqual({ base: "light", accent: "yellow" });
  });
  it("keeps Match phone as a choice and resolves it from the device hint", () => {
    expect(APPEARANCES.map((a) => a.key)).toEqual(["system", "dark", "light"]);
    expect(parseTheme("system.blue")).toEqual({ base: "system", accent: "blue" });
    expect(resolveTheme({ base: "system", accent: "blue" }, "light")).toEqual({ base: "light", accent: "blue" });
    expect(resolveTheme({ base: "system", accent: "blue" }, undefined)).toEqual({ base: "dark", accent: "blue" });
    expect(resolveTheme({ base: "system", accent: "blue" }, "neon").base).toBe("dark");
    expect(resolveTheme({ base: "light", accent: "green" }, "dark").base).toBe("light");
  });
  it("gives new accounts Match phone while devices with no choice stay dark", () => {
    expect(NEW_ACCOUNT_THEME.base).toBe("system");
    expect(DEFAULT_THEME.base).toBe("dark");
  });
  it("only acts in the head script when the saved choice is Match phone", () => {
    expect(SYSTEM_THEME_SCRIPT).toContain("wt-theme=system\\.");
    expect(SYSTEM_THEME_SCRIPT).toContain(BASES[1].themeColor);
    expect(() => new Function(SYSTEM_THEME_SCRIPT)).not.toThrow();
  });
  it("moves removed accents to the nearest kept one", () => {
    expect(parseTheme("dark.pink").accent).toBe("coral");
    expect(parseTheme("light.purple").accent).toBe("blue");
    expect(parseTheme("dark.cyan").accent).toBe("blue");
    expect(parseTheme("dark.teal").accent).toBe("green");
    expect(parseTheme("beige.lime")).toEqual({ base: "light", accent: "green" });
  });
  it("moves people who chose the removed beige base to light, keeping their accent", () => {
    expect(parseTheme("beige.orange")).toEqual({ base: "light", accent: "orange" });
  });
  it("gives the status bar colour for each base", () => {
    expect(themeColor("dark")).toBe("#0c0c0d");
    expect(themeColor("light")).toBe("#f7f7f5");
  });
});

/** WCAG contrast of two hex colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe("accent contrast", () => {
  it("bright shades read on the dark base, deep shades on light (4.5:1)", () => {
    for (const a of ACCENTS) {
      expect(contrast(a.dark, "#0c0c0d"), `${a.key} on dark`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(a.light, "#f7f7f5"), `${a.key} on light`).toBeGreaterThanOrEqual(4.5);
      // Button text: white on the deep shade.
      expect(contrast(a.light, "#ffffff"), `white on ${a.key}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("globals.css", () => {
  it("has every accent with the same shades as lib/theme.ts", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const [first, ...rest] = ACCENTS;
    expect(css).toContain(`--accent-bright: ${first.dark};`);
    expect(css).toContain(`--accent-deep: ${first.light};`);
    for (const a of rest) expect(css).toContain(`[data-accent="${a.key}"] { --accent-bright: ${a.dark}; --accent-deep: ${a.light}; }`);
  });
});

it("keeps destructive button text readable in all bases",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
  const pairs=[...css.matchAll(/--destructive: (#[a-f0-9]+);\s*--destructive-foreground: (#[a-f0-9]+);/g)];
  expect(pairs).toHaveLength(2);
  for(const [,background,text] of pairs) expect(contrast(background,text)).toBeGreaterThanOrEqual(4.5);
});

describe("form field outline", () => {
  it("is 3:1 against the surfaces fields sit on, in both bases", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const [dark, light] = [...css.matchAll(/--input: (#[0-9a-f]{6});/g)].map((m) => m[1]);
    for (const surface of ["#17171a", "#0c0c0d", "#1d1d21"]) expect(contrast(dark, surface)).toBeGreaterThanOrEqual(3);
    for (const surface of ["#ffffff", "#f7f7f5", "#efefec"]) expect(contrast(light, surface)).toBeGreaterThanOrEqual(3);
  });
});
