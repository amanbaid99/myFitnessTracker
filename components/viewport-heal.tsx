"use client";

import { useEffect } from "react";
import { viewportStuck } from "@/lib/viewport";

/**
 * Works around an iOS 26 home screen app bug: the page height can be stuck
 * short of the screen after launch, a return from the background or the
 * keyboard closing, leaving space under the tab bar until a scroll. When
 * that is detected, the shell is laid out again (what the scroll does),
 * keeping the scroll position. On screens without the shell, elements
 * marked data-viewport-heal (fixed bottom bars) are laid out again instead.
 * Does nothing in the browser or elsewhere.
 */
export function ViewportHeal() {
  useEffect(() => {
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const heal = () => {
      const stuck = viewportStuck({
        standalone,
        portrait: window.matchMedia("(orientation: portrait)").matches,
        screenHeight: window.screen.height,
        innerHeight: window.innerHeight,
      });
      if (!stuck) return;
      const shell = document.getElementById("app-shell");
      const scroller = document.getElementById("app-scroll");
      if (!shell) {
        // Screens where the page itself scrolls (the workout logger): its fixed
        // bottom bar stays at the stuck height, floating mid-screen. Lay the bar
        // out again and nudge the scroll, which is what a swipe does.
        const y = window.scrollY;
        document.querySelectorAll<HTMLElement>("[data-viewport-heal]").forEach((el) => {
          el.style.display = "none";
          void el.offsetHeight;
          el.style.display = "";
        });
        window.scrollTo(0, y > 0 ? y - 1 : y + 1);
        window.scrollTo(0, y);
        return;
      }
      const top = scroller?.scrollTop ?? 0;
      shell.style.display = "none";
      void shell.offsetHeight;
      shell.style.display = "";
      window.scrollTo(0, 0);
      if (scroller) scroller.scrollTop = top;
    };
    // iOS settles the size a moment after these events, so check soon after too.
    const soon = () => {
      heal();
      timers.push(setTimeout(heal, 150), setTimeout(heal, 600));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") soon();
    };
    soon();
    window.addEventListener("pageshow", soon);
    window.addEventListener("resize", soon);
    window.addEventListener("focusout", soon);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("pageshow", soon);
      window.removeEventListener("resize", soon);
      window.removeEventListener("focusout", soon);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
