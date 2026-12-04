"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { EQUIPMENT } from "@/lib/muscles";
import { pickerList } from "@/lib/quick-log";
import { MASK } from "@/lib/mask";
import { cn } from "@/lib/utils";

export interface PickerItem {
  id: string;
  name: string;
  equipment: string;
}

/**
 * Choose an exercise for a quick log: recent ones first, then the whole
 * library A to Z, filtered by search and equipment. A name that is not in
 * the library can be added as a new exercise.
 */
export function ExercisePicker({ library, recentIds, added, onPick, onClose }: {
  library: PickerItem[];
  /** Exercises logged most recently, newest first. */
  recentIds: string[];
  /** Already in this quick log, marked in the list. */
  added: string[];
  onPick: (pick: { id: string } | { name: string }) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [equipment, setEquipment] = useState<string | null>(null);
  const { recent, all, exact } = pickerList(library, { query, equipment, recentIds });
  const typed = query.trim();
  const usedEquipment = EQUIPMENT.filter((eq) => library.some((e) => e.equipment === eq));

  const row = (e: PickerItem) => (
    <li key={e.id}>
      <button type="button" onClick={() => onPick({ id: e.id })} className="flex min-h-12 w-full items-center gap-3 px-3 text-left active:bg-muted">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base">{e.name}</span>
          <span className="block text-xs capitalize text-muted-foreground">{e.equipment}{added.includes(e.id) ? " · already added" : ""}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </li>
  );

  return createPortal(
    <Sheet title="Choose an exercise" onClose={onClose}>
      <div className="min-h-[65dvh] space-y-3">
        <label className="relative block">
          <span className="sr-only">Search exercises</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Search or type a new one" className={`pl-9 ${MASK}`} autoComplete="off"
            onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); if (exact) onPick({ id: exact.id }); else if (typed) onPick({ name: typed }); } }} />
        </label>
        {usedEquipment.length > 1 && (
          <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1" role="group" aria-label="Filter by equipment">
            {[null, ...usedEquipment].map((eq) => (
              <button key={eq ?? "all"} type="button" aria-pressed={equipment === eq} onClick={() => setEquipment(eq)}
                className={cn("min-h-11 shrink-0 rounded-full border px-3.5 text-sm capitalize", equipment === eq ? "border-primary bg-accent font-medium text-accent-foreground" : "text-muted-foreground")}>
                {eq ?? "All"}
              </button>
            ))}
          </div>
        )}
        {recent.length > 0 && (
          <section aria-label="Recent">
            <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Recent</h3>
            <ul className="divide-y rounded-xl border">{recent.map(row)}</ul>
          </section>
        )}
        <section aria-label={recent.length ? "All exercises" : "Exercises"}>
          {recent.length > 0 && <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">All exercises</h3>}
          {all.length
            ? <ul className="divide-y rounded-xl border">{all.map(row)}</ul>
            : !typed && <p className="py-4 text-center text-sm text-muted-foreground">No exercises yet. Type a name to add one.</p>}
        </section>
        {typed && !exact && (
          <button type="button" onClick={() => onPick({ name: typed })} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-dashed px-3 text-left active:bg-muted">
            <Plus className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 truncate">Add <span className={`font-medium ${MASK}`}>{typed}</span> as a new exercise</span>
          </button>
        )}
      </div>
    </Sheet>,
    document.body,
  );
}
