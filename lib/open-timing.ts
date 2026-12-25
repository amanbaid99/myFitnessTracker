/** An open slower than this is reported (ms from tapping to the page running). */
export const SLOW_OPEN_MS = 2000;

/**
 * The slow_app_open properties, or null for a quick open. The path keeps
 * only its first segment, so no workout or exercise id is sent. Pure.
 */
export function openTiming(o: {
  responseStart: number | null; domInteractive: number | null; mounted: number;
  shellShown: boolean; controlled: boolean; standalone: boolean; path: string; navigationType: string | null;
}) {
  if (o.mounted < SLOW_OPEN_MS) return null;
  const round = (n: number | null) => (n === null ? null : Math.round(n));
  return {
    response_ms: round(o.responseStart),
    interactive_ms: round(o.domInteractive),
    mounted_ms: round(o.mounted),
    shell_shown: o.shellShown,
    sw_controlled: o.controlled,
    standalone: o.standalone,
    screen: `/${o.path.split("/")[1] ?? ""}`,
    navigation: o.navigationType,
  };
}
