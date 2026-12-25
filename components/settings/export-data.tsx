"use client";

import { useState } from "react";
import { ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { exportFileName, type ExportKind } from "@/lib/export";
import { localDay } from "@/lib/body-weight";

const LABEL: Record<ExportKind, string> = { workouts: "Workouts", "body-weight": "Body weight" };

/** Hands a file to the person: the share sheet in the iPhone Home Screen app (no downloads there), else a download. */
async function deliver(file: File) {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if (e instanceof DOMException && e.name === "AbortError") return;
      throw e;
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Settings row: download every logged workout set, or the body weight log,
 * as a CSV file (backlog 29). Online only; the files are built on the
 * server from the person's own rows (app/api/export).
 */
export function ExportData() {
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: ExportKind) {
    setBusy(kind);
    setError(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/export?kind=${kind}&tz=${encodeURIComponent(tz)}`, { cache: "no-store" });
      if (!res.ok || !res.headers.get("content-type")?.startsWith("text/csv")) throw new Error(String(res.status));
      const blob = await res.blob();
      await deliver(new File([blob], exportFileName(kind, localDay()), { type: "text/csv" }));
      track("data_exported", { kind });
    } catch {
      setError(navigator.onLine === false ? "You're offline. Connect and try again." : "Couldn't export. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <Download className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Export my data</span>
          <span className="block text-xs text-muted-foreground">Workouts and body weight as CSV files</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <div className="px-4 pb-4">
        <p className="text-sm text-muted-foreground">Every finished workout with its sets, or every body weight you logged. Opens in any spreadsheet.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["workouts", "body-weight"] as const).map((kind) => (
            <Button key={kind} variant="tonal" disabled={busy !== null} onClick={() => run(kind)}>
              {busy === kind ? "Preparing…" : LABEL[kind]}
            </Button>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
