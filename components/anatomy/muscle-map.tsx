"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronDown, PersonStanding } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rankedWorkload, workoutBodyLink } from "@/lib/anatomy";
import { track } from "@/lib/analytics";
import { MASK } from "@/lib/mask";
import { AtlasSheet, atlasTheme } from "./atlas-sheet";
import { heatColor, WorkoutBodyDiagram } from "./workout-body-diagram";

const TOP = 3;

function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-base"] });
  return () => observer.disconnect();
}

/** A full-width body heatmap with a most-to-least list; the darkest muscle did the most work. */
export function MuscleMap({ workload, title, note }: {
  /** Amount of work per muscle group, in any unit; shading is relative to the top muscle. */
  workload: Record<string, number>;
  title: string;
  /** How the amounts were counted, shown under "How this is worked out". */
  note: string;
}) {
  const theme = useSyncExternalStore(subscribeTheme, atlasTheme, () => "dark" as const);
  const [open3d, setOpen3d] = useState(false);
  const [all, setAll] = useState(false);
  const ranked = rankedWorkload(workload);
  // The top three answer "what did I train"; the rest sit behind Show all (Aman, 25 Dec).
  const shown = all ? ranked : ranked.slice(0, TOP);
  return (
    <section aria-label={title} className={`rounded-2xl border bg-card p-5 ${MASK}`}>
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight"><PersonStanding className="size-4 text-primary" aria-hidden />{title}</h2>
      {ranked.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No muscles to show yet. Finish a workout to see them here.</p>
      ) : (
        <>
          <WorkoutBodyDiagram workload={workload} />
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" aria-hidden>
            <span>Less</span>
            <span className="h-2 flex-1 rounded-full" style={{ background: `linear-gradient(to right, ${heatColor(0)}, ${heatColor(1)})` }} />
            <span>Most worked</span>
          </div>
          <Button variant="secondary" className="mt-4 w-full" onClick={() => { track("anatomy_opened", { from: "weekly_analysis", presentation: "detailed" }); setOpen3d(true); }}>View in 3D</Button>
          <h3 className="mt-5 text-sm font-medium">Most worked</h3>
          <ul className="mt-3 space-y-3">{shown.map(({ muscle, share }) => <li key={muscle} className="text-sm">
            <div className="flex justify-between gap-3"><span className="inline-block first-letter:uppercase">{muscle}</span><span className="tabular-nums text-muted-foreground">{Math.round(share * 100)}%</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${Math.max(4, share * 100)}%`, background: heatColor(share) }} /></div>
          </li>)}</ul>
          {ranked.length > TOP && <Button variant="ghost" className="mt-2 w-full" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${ranked.length} muscles`}</Button>}
        </>
      )}
      <details className="group mt-2 text-xs text-muted-foreground">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 font-medium [&::-webkit-details-marker]:hidden">How this is worked out<ChevronDown className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
        <p className="leading-relaxed">{note}</p>
      </details>
      {open3d && <AtlasSheet url={workoutBodyLink(workload, theme)} title={title} onClose={() => setOpen3d(false)} />}
    </section>
  );
}
