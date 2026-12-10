"use client";

import { useEffect } from "react";
import { captureError } from "@/lib/analytics";
import { DEFAULT_THEME, themeColor } from "@/lib/theme";
import "./globals.css";

/**
 * Last-resort screen when the root layout itself breaks, so a crash never
 * shows a blank page. It replaces the whole document, so it carries its
 * own html and body in the default dark theme, and reports the crash to
 * PostHog error tracking.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    captureError(error, "global");
  }, [error]);

  return (
    <html lang="en" data-base={DEFAULT_THEME.base} data-accent={DEFAULT_THEME.accent} className="dark h-full antialiased" style={{ backgroundColor: themeColor(DEFAULT_THEME.base) }}>
      <body className="min-h-full bg-background text-foreground">
        <title>Something went wrong · Repd</title>
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-6 pt-safe">
          <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Repd could not load. Any sets you logged are saved on this phone. Check your connection and try again.
          </p>
          {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Ref: {error.digest}</p>}
          <button
            type="button"
            onClick={retry}
            className="mt-6 h-12 w-full rounded-xl bg-primary text-base font-medium text-primary-foreground"
          >
            Try again
          </button>
          {/* A full reload, in case the app's own code is what broke. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point here */}
          <a href="/" className="mt-2 flex h-12 w-full items-center justify-center rounded-xl text-sm text-muted-foreground">
            Back to Today
          </a>
        </main>
      </body>
    </html>
  );
}
