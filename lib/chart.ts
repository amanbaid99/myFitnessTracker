/**
 * The y range for a trend line: one unit of headroom either side of the
 * data, on whole numbers, never below `minimum`. Shared by the Progress
 * overview cards and the Measurements chart so the same body weights are
 * drawn on the same scale in both places.
 */
export function trendDomain(values: number[], minimum?: number): [number, number] {
  const lo = Math.max(minimum ?? -Infinity, Math.floor(Math.min(...values) - 1));
  const hi = Math.max(lo + 1, Math.ceil(Math.max(...values) + 1));
  return [lo, hi];
}
