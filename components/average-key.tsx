/** Says which line is which: the dots are each weigh-in, the dashes the 7-day average. */
export function AverageKey() {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-primary" aria-hidden /> Each weigh-in
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden /> 7-day average
      </span>
    </p>
  );
}
