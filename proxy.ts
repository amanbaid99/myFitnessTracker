import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except Next internals, the service worker, the manifest and
    // static files. The PWA must be able to fetch these while signed out.
    // rpi/ is analytics (next.config.ts rewrites), which needs no session;
    // splash is the public launch image (app/splash); shell.html is the
    // service worker's loading skeleton, which must never become /login.
    "/((?!_next/static|_next/image|rpi/|splash|sw\\.js|shell\\.html|manifest\\.webmanifest|offline\\.html|favicon\\.ico|.*\\.(?:png|svg|ico|webp|jpg)$).*)",
  ],
};
