/**
 * Launch screen for the installed app (Aman, 6 Dec): the theme's background
 * with the Repd logo in the middle, instead of a blank white or black screen
 * while the app opens.
 *
 * iPhones need one startup image per screen size, linked with a media query
 * (apple-touch-startup-image); iOS shows it until the page first paints, which
 * covers a slow first response. The images are drawn on demand by
 * app/splash/route.tsx in the person's theme (from the theme cookie when the
 * page is loaded). Android builds its own launch screen from the manifest's
 * background colour and icon.
 */

import { ACCENTS, BASES, type ResolvedTheme } from "./theme";

/** iPhone screens in CSS points and pixel ratio, portrait (the app is portrait only). */
export const IPHONE_SCREENS = [
  { w: 440, h: 956, r: 3 }, // 16 Pro Max, 17 Pro Max
  { w: 420, h: 912, r: 3 }, // Air
  { w: 402, h: 874, r: 3 }, // 16 Pro, 17, 17 Pro
  { w: 430, h: 932, r: 3 }, // 14 Pro Max, 15 Plus and Pro Max, 16 Plus
  { w: 393, h: 852, r: 3 }, // 14 Pro, 15, 15 Pro, 16
  { w: 428, h: 926, r: 3 }, // 12 and 13 Pro Max, 14 Plus
  { w: 390, h: 844, r: 3 }, // 12, 13, 14, 16e
  { w: 375, h: 812, r: 3 }, // X, XS, 11 Pro, 12 and 13 mini
  { w: 414, h: 896, r: 3 }, // XS Max, 11 Pro Max
  { w: 414, h: 896, r: 2 }, // XR, 11
  { w: 414, h: 736, r: 3 }, // 6 to 8 Plus
  { w: 375, h: 667, r: 2 }, // 6 to 8, SE 2 and 3
  { w: 320, h: 568, r: 2 }, // SE (first)
] as const;

/** Pixel sizes we are willing to draw (anything else is refused). */
export function isSplashSize(width: number, height: number): boolean {
  return IPHONE_SCREENS.some((s) => s.w * s.r === width && s.h * s.r === height);
}

/** Background and logo colours for a theme. */
export function splashColors(theme: ResolvedTheme): { background: string; logo: string } {
  const base = BASES.find((b) => b.key === theme.base)!;
  const accent = ACCENTS.find((a) => a.key === theme.accent)!;
  return { background: base.themeColor, logo: theme.base === "dark" ? accent.dark : accent.light };
}

/** The startup image links for a theme, for Next's appleWebApp.startupImage. */
export function splashImages(theme: ResolvedTheme): { url: string; media: string }[] {
  return IPHONE_SCREENS.map(({ w, h, r }) => ({
    url: `/splash?theme=${theme.base}.${theme.accent}&w=${w * r}&h=${h * r}`,
    media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
  }));
}

/** The Repd flexed-arm mark (public/icons/icon.svg) without its square, in one colour. */
export const LOGO_PATH = "M432 392 L162 404 L100 350 L214 140 L232 102 L318 96 L338 150 L282 176 L202 318 L310 248 L432 330";

export function logoSvg(color: string): string {
  // viewBox hugs the stroke (with room for the pointed corners) so the mark is centred in whatever box draws it.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="62 58 408 384"><path d="${LOGO_PATH}" fill="none" stroke="${color}" stroke-width="36" stroke-linejoin="miter" stroke-miterlimit="4"/></svg>`;
}
