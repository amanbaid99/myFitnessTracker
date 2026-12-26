"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Pause, PersonStanding, Play, X } from "lucide-react";
import { AtlasSheet, atlasTheme } from "@/components/anatomy/atlas-sheet";
import { Button } from "@/components/ui/button";
import { SheetFrame } from "@/components/ui/sheet-frame";
import { track } from "@/lib/analytics";
import { musclesLink } from "@/lib/anatomy";
import { demoPictures, type DemoSteps } from "@/lib/exercise-demos";
import { LIBRARY_DEMO } from "@/lib/exercise-library";
import { MASK } from "@/lib/mask";
import { cn } from "@/lib/utils";

/** How long each position shows before fading to the other (ms). */
const HOLD_MS = 1400;

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (notify: () => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/**
 * How to do an exercise: two drawings fading between the positions of one
 * rep, the steps, tips, and its muscles in 3D. The steps load when this
 * opens (lib/exercise-demo-steps.json), so they cost nothing until then.
 */
export function ExerciseDemoSheet({ name, demo, groups, onClose }: {
  name: string;
  /** From demoFor (lib/exercise-demos.ts). */
  demo: string;
  groups: string[];
  onClose: () => void;
}) {
  const [info, setInfo] = useState<DemoSteps | null>(null);
  const [failed, setFailed] = useState(false);
  const [atlas, setAtlas] = useState<string | null>(null);

  // Catalogue guides (free-exercise-db photos and steps) or RepDB drawings (Aman, 26 Dec).
  const photo = demo.startsWith(LIBRARY_DEMO);
  useEffect(() => {
    let live = true;
    const load = photo
      ? import("@/lib/exercise-library-steps.json").then((all) => ({ steps: (all.default as Record<string, string[]>)[demo.slice(LIBRARY_DEMO.length)] ?? [], tips: [] }))
      : import("@/lib/exercise-demo-steps.json").then((all) => (all.default as Record<string, DemoSteps>)[demo] ?? { steps: [], tips: [] });
    load
      .then((found) => live && setInfo(found))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [demo, photo]);

  if (atlas) return <AtlasSheet url={atlas} title={`${name}: muscles worked`} onClose={() => setAtlas(null)} />;
  const link = () => musclesLink(groups, atlasTheme());

  return (
    <SheetFrame onClose={onClose} labelledBy="demo-title" layer="z-[55]" className="flex max-h-[92dvh] flex-col">
      <div className="flex items-start gap-2 px-5 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 id="demo-title" className={cn("break-words text-lg font-semibold leading-snug", MASK)}>{name}</h2>
          <p className="text-sm text-muted-foreground">How to do it</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
          <X />
        </Button>
      </div>
      <div className="overflow-y-auto px-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {failed ? (
          <p role="alert" className="py-6 text-sm text-muted-foreground">Could not load this guide. Check your connection and open it again.</p>
        ) : !info ? (
          <div role="status" aria-label="Loading the guide" className="aspect-square max-h-80 w-full rounded-2xl bg-muted/50" />
        ) : (
          <>
            <Rep pictures={demoPictures(demo, Boolean(info.hold))} photo={photo} />
            <ol className="mt-5 space-y-3">
              {info.steps.map((step, i) => (
                <li key={step} className="flex gap-3 text-sm leading-relaxed">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums" aria-hidden>{i + 1}</span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            {info.tips.length > 0 && (
              <div className="mt-5 rounded-2xl bg-muted/50 p-4">
                <h3 className="text-sm font-semibold">Keep in mind</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-muted-foreground">
                  {info.tips.map((tip) => <li key={tip}>{tip}</li>)}
                </ul>
              </div>
            )}
          </>
        )}
        {link() && (
          <Button size="lg" variant="secondary" className="mt-5 w-full" onClick={() => { track("anatomy_opened", { from: "exercise_demo" }); setAtlas(link()); }}>
            <PersonStanding /> See the muscles in 3D
          </Button>
        )}
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          A general guide, not medical advice.{" "}
          {photo
            ? <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noreferrer nofollow" className="underline underline-offset-2">Photos and steps from free-exercise-db (public domain)</a>
            : <a href="https://repdb.co" target="_blank" rel="noreferrer nofollow" className="underline underline-offset-2">Exercise data by RepDB (repdb.co)</a>}
        </p>
      </div>
    </SheetFrame>
  );
}

/** One rep: the two positions fade back and forth, with a pause button. Side by side when motion is reduced. */
function Rep({ pictures, photo = false }: { pictures: string[]; /** Catalogue photos are 3:2, drawings square. */ photo?: boolean }) {
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [missing, setMissing] = useState(false);
  const moves = pictures.length > 1 && !reduced;

  useEffect(() => {
    if (!moves || !playing) return;
    const timer = setInterval(() => setShown((n) => (n + 1) % pictures.length), HOLD_MS);
    return () => clearInterval(timer);
  }, [moves, playing, pictures.length]);

  // Offline and not seen before: the steps below still help.
  if (missing) return <p className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">{photo ? "The photos need" : "The drawing needs"} a connection. The steps are below.</p>;

  const picture = (src: string, i: number, className: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- small files already sized for this sheet
    <img key={src} src={src} alt={pictures.length === 1 ? "The position to hold" : `Position ${i + 1} of the rep`} width={photo ? 480 : 440} height={photo ? 320 : 440} onError={() => setMissing(true)} className={className} />
  );
  if (pictures.length === 1) return picture(pictures[0], 0, "mx-auto aspect-square w-full max-w-80 rounded-2xl");
  const shape = photo ? "aspect-[3/2] object-cover" : "aspect-square";
  if (reduced) return <div className="grid grid-cols-2 gap-2">{pictures.map((src, i) => picture(src, i, cn(shape, "w-full rounded-2xl")))}</div>;
  return (
    <div className={cn("relative mx-auto w-full overflow-hidden rounded-2xl bg-muted/50", photo ? "aspect-[3/2]" : "aspect-square max-w-80")}>
      {pictures.map((src, i) => picture(src, i, cn("absolute inset-0 size-full transition-opacity duration-500", photo && "object-cover", i === 0 || shown === i ? "opacity-100" : "opacity-0")))}
      <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause the demo" : "Play the demo"} className="absolute bottom-2 right-2 flex size-11 items-center justify-center rounded-full bg-background/80 text-foreground backdrop-blur active:bg-background">
        {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
      </button>
    </div>
  );
}
