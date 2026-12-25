/**
 * A tab screen's header in the Ascent style (Aman, 25 Dec): a muted eyebrow
 * in the avatar's row, then the large title full width below it.
 */
export function ScreenHeader({ title, subtitle, eyebrow }: { title: string; subtitle?: string; eyebrow?: string }) {
  return (
    <header className="mb-6">
      {/* Without an eyebrow (screens with a back link above), the title keeps clear of the avatar itself. */}
      {eyebrow && <p className="text-eyebrow mb-1 flex min-h-11 items-center pr-14">{eyebrow}</p>}
      <h1 className={`min-w-0 break-words text-title ${eyebrow ? "" : "pr-14"}`}>{title}</h1>
      {subtitle && <p className="mt-2 break-words text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  );
}

export function ComingSoon({ milestone, children }: { milestone: number; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
      <p>{children}</p>
      <p className="mt-2 text-xs">Arrives in Milestone {milestone}.</p>
    </div>
  );
}
