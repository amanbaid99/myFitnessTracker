/**
 * iOS 26 home screen apps sometimes open (or come back from the
 * background, or close the keyboard) with the page height stuck well short
 * of the screen, leaving empty space under the tab bar until a scroll.
 * True when the numbers say the page is stuck like that. Pure.
 *
 * The status bar can take up to about 60 px when the app draws below it, so
 * only a larger shortfall counts. iOS keeps screen.height in portrait terms,
 * so the check is only made in portrait.
 */
export function viewportStuck(v: { standalone: boolean; portrait: boolean; screenHeight: number; innerHeight: number }): boolean {
  if (!v.standalone || !v.portrait || v.screenHeight <= 0 || v.innerHeight <= 0) return false;
  return v.screenHeight - v.innerHeight > 100;
}
