"use client";

import { useEffect } from "react";
import { viewportStuck } from "@/lib/viewport";

/**
 * Works around an iOS 26 home screen app bug: the page height can be stuck
 * short of the screen after launch, a return from the background or the
 * keyboard closing, leaving space under the tab bar until a scroll, or
 * fixed bars shifted out of place. When that is detected, the shell is laid
 * out again (what the scroll does), or on the workout screen the scroll is
 * nudged, keeping the scroll position. Does nothing in the browser.
 */
export function ViewportHeal() {
  useEffect(() => {
    const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const heal = () => {
      const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
      const stuck = viewportStuck({
        standalone,
        portrait: window.matchMedia("(orientation: portrait)").matches,
        screenHeight: window.screen.height,
        innerHeight: window.innerHeight,
      }) || (!typing && (window.visualViewport?.offsetTop ?? 0) > 1);
      if (!stuck) return;
      const shell = document.getElementById("app-shell");
      const scroller = document.getElementById("app-scroll");
      if (!shell) {
        // Pages that scroll the window (the workout): after the keyboard
        // closes iOS can leave fixed bars (rest timer, status strip) shifted
        // until a scroll, so nudge the scroll and put it back (Aman, 26 Dec).
        const y = window.scrollY;
        window.scrollTo(0, y + 1);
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
