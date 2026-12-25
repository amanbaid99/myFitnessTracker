"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";
import { openTiming } from "@/lib/open-timing";

/**
 * Reports a slow app open (Aman, 25 Dec: a black screen for 10 s after a
 * long break) so the cause can be found: when the server answered, when
 * the page could run, whether the loading shell showed and whether the
 * service worker was in charge. Timings and flags only, no personal data.
 */
export function OpenTiming() {
  useEffect(() => {
    let shellAt: number | null = null;
    try {
      const v = sessionStorage.getItem("repd-shell");
      if (v) { shellAt = Number(v); sessionStorage.removeItem("repd-shell"); }
    } catch {}
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const result = openTiming({
      responseStart: nav?.responseStart ?? null,
      domInteractive: nav?.domInteractive ?? null,
      mounted: performance.now(),
      shellShown: shellAt !== null,
      controlled: Boolean(navigator.serviceWorker?.controller),
      standalone: matchMedia("(display-mode: standalone)").matches,
      path: location.pathname,
      navigationType: nav?.type ?? null,
    });
    if (result) track("slow_app_open", result);
  }, []);
  return null;
}
