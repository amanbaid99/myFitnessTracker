"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { GripVertical } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { MASK } from "@/lib/mask";
import { dropIndex, moveIndex } from "@/lib/reorder";
import { cn } from "@/lib/utils";

export interface ReorderItem {
  id: string;
  name: string;
  /** A short second line, such as "3 × 10" or "Superset A". */
  detail?: string;
}

interface Drag {
  id: string;
  from: number;
  pointerId: number;
  startY: number;
  startScroll: number;
  centers: number[];
  height: number;
}

/**
 * The day's exercises in a bottom sheet: hold the handle and drag a row into
 * place, then Save. Handles also move with the arrow keys. Nothing is written
 * until Save, so closing the sheet throws the new order away.
 */
export function ReorderSheet({ items, hint, onSave, onClose }: {
  items: ReorderItem[];
  hint?: string;
  onSave: (orderedIds: string[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const [order, setOrder] = useState(() => items.map((i) => i.id));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const byId = new Map(items.map((i) => [i.id, i]));
  const changed = order.some((id, i) => id !== items[i]?.id);
  const target = drag ? dropIndex(drag.centers, drag.from, offset) : -1;

  function scroller() {
    return list.current?.closest("dialog") ?? null;
  }

  function start(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (busy || drag || (event.pointerType === "mouse" && event.button !== 0)) return;
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const from = order.indexOf(id);
    if (!rows[from]) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rects = rows.map((r) => r.getBoundingClientRect());
    setDrag({
      id,
      from,
      pointerId: event.pointerId,
      startY: event.clientY,
      startScroll: scroller()?.scrollTop ?? 0,
      centers: rects.map((r) => r.top + r.height / 2),
      height: rects[from].height,
    });
    setOffset(0);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    // Scroll the sheet when the finger nears its top or bottom edge.
    const box = scroller();
    if (box) {
      const rect = box.getBoundingClientRect();
      const edge = 56;
      if (event.clientY < rect.top + edge) box.scrollTop -= 8;
      else if (event.clientY > rect.bottom - edge) box.scrollTop += 8;
    }
    const scrolled = (box?.scrollTop ?? 0) - drag.startScroll;
    setOffset(event.clientY - drag.startY + scrolled);
  }

  function end(event: PointerEvent<HTMLButtonElement>) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const to = dropIndex(drag.centers, drag.from, offset);
    if (to !== drag.from) {
      setOrder(moveIndex(order, drag.from, to));
      setAnnounce(`${byId.get(drag.id)?.name} moved to position ${to + 1} of ${order.length}.`);
    }
    setDrag(null);
    setOffset(0);
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    const dir = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!dir || busy) return;
    event.preventDefault();
    const from = order.indexOf(id);
    const to = from + dir;
    if (to < 0 || to >= order.length) return;
    setOrder(moveIndex(order, from, to));
    setAnnounce(`${byId.get(id)?.name} moved to position ${to + 1} of ${order.length}.`);
    requestAnimationFrame(() => handles.current.get(id)?.focus());
  }

  /** How far a resting row slides to make room for the dragged one. */
  function shift(index: number): number {
    if (!drag || index === drag.from) return 0;
    if (drag.from < index && index <= target) return -drag.height;
    if (target <= index && index < drag.from) return drag.height;
    return 0;
  }

  async function save() {
    if (!changed) return onClose();
    setBusy(true);
    setError(null);
    try {
      const message = await onSave(order);
      if (message) setError(message);
      else onClose();
    } catch {
      setError("Could not save the new order. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <Sheet title="Reorder exercises" disabled={busy} onClose={onClose}>
      <p className="mb-3 text-sm text-muted-foreground">
        Hold <GripVertical className="inline size-4 align-text-bottom" aria-label="the handle" /> and drag an exercise into place.
        {hint ? ` ${hint}` : ""}
      </p>
      <ol ref={list} className={cn("divide-y rounded-2xl border", MASK)} aria-busy={busy}>
        {order.map((id, index) => {
          const item = byId.get(id);
          if (!item) return null;
          const dragging = drag?.id === id;
          return (
            <li
              key={id}
              className={cn(
                "relative flex min-h-14 items-center gap-3 py-2 pl-4 pr-1",
                dragging ? "z-10 rounded-xl bg-card shadow-lg ring-2 ring-primary" : drag && "transition-transform duration-150",
              )}
              style={{ transform: `translateY(${dragging ? offset : shift(index)}px)` }}
            >
              <span className="w-5 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{index + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{item.name}</span>
                {item.detail && <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>}
              </span>
              <button
                type="button"
                ref={(el) => {
                  if (el) handles.current.set(id, el);
                  else handles.current.delete(id);
                }}
                aria-label={`Move ${item.name}, position ${index + 1} of ${order.length}. Use the arrow keys.`}
                disabled={busy}
                onPointerDown={(e) => start(e, id)}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                onKeyDown={(e) => nudge(e, id)}
                className={cn(
                  "flex size-11 shrink-0 touch-none select-none items-center justify-center rounded-lg text-muted-foreground",
                  dragging ? "cursor-grabbing text-primary" : "cursor-grab active:bg-muted",
                )}
              >
                <GripVertical className="size-5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">{announce}</p>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2 pb-[env(safe-area-inset-bottom)]">
        <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button disabled={busy || !changed} onClick={() => void save()}>{busy ? "Saving…" : "Save order"}</Button>
      </div>
    </Sheet>,
    document.body,
  );
}
