/**
 * Covers the area behind the iPhone status bar with the page colour, so
 * scrolled content never shows through behind the clock in the installed
 * app. Zero height in a normal browser tab, where the inset is zero.
 */
export function StatusBarCover() {
  return <div aria-hidden className="status-bar-cover pointer-events-none fixed inset-x-0 top-0 z-30 bg-background" />;
}
