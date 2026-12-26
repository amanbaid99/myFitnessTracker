"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Open sheets, newest last, so Escape and Tab only act on the top one when
// a sheet opens over another (the muscle map over a recap, for example).
const stack: symbol[] = [];
let savedOverflow = "";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The shared bottom-sheet frame: one scrim, one panel shape, and the
 * keyboard behaviour of a modal (focus moves in, Tab stays inside, Escape
 * closes, focus returns to what opened it). Each sheet keeps its own
 * header and layout inside. `Sheet` (components/ui/sheet.tsx) builds on the
 * native dialog for short editors; this frame is for sheets with their own
 * fixed heights and scrolling regions.
 */
export function SheetFrame({
  onClose,
  labelledBy,
  label,
  className,
  layer = "z-50",
  children,
}: {
  onClose: () => void;
  /** id of the visible heading; or give `label` when there is none. */
  labelledBy?: string;
  label?: string;
  /** Panel classes on top of the shared shape (padding, height, flex). */
  className?: string;
  /** Stacking layer; sheets that open over other sheets use z-[55]. */
  layer?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const id = Symbol("sheet");
    stack.push(id);
    const previous = document.activeElement as HTMLElement | null;
    if (stack.length === 1) savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const element = panel.current!;
    if (!element.contains(document.activeElement)) element.focus({ preventScroll: true });

    function onKey(event: KeyboardEvent) {
      // A confirm (components/confirm-dialog.tsx) above the sheet owns the keys.
      if (stack.at(-1) !== id || document.querySelector('[role="alertdialog"]')) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === element)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(id), 1);
      if (stack.length === 0) document.body.style.overflow = savedOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className={cn("fixed inset-x-0 top-0 h-app flex items-end bg-black/50 backdrop-blur-[2px]", layer)} onClick={() => onClose()}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        tabIndex={-1}
        className={cn("mx-auto w-full max-w-lg rounded-t-3xl border bg-popover outline-none", className)}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
