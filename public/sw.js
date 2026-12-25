// Service worker: makes the app installable, caches build assets and shows a
// friendly page instead of the browser's error when a screen is opened
// offline. Logging through a dropout is handled in the page itself (the
// IndexedDB outbox in lib/outbox), not here. It also shows workout
// reminders sent by Web Push (supabase/functions/workout-reminders) and opens
// the workout when a notification is tapped.

const CACHE = "wt-static-v2";
const OFFLINE_URL = "/offline.html";
const SHELL_URL = "/shell.html";
// How long a page may take before the loading shell shows (Aman, 25 Dec).
const SHELL_AFTER_MS = 350;
// Pages still on their way after the shell showed, by URL, for the shell's repeat request.
const pending = new Map();

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, SHELL_URL, "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build assets never change, so cache-first is safe. Exercise
  // drawings do not change either, and one seen before then works offline.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/exercises/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages: always the network (auth depends on it); offline page as fallback.
  // A slow answer (a server cold start after the app sat unused) shows the
  // loading shell at once instead of a black screen. The shell asks for the
  // same URL again and gets the response already loading, so the page is
  // fetched once.
  if (request.mode === "navigate") {
    const offline = () => caches.match(OFFLINE_URL);
    const waiting = pending.get(url.href);
    if (waiting) {
      pending.delete(url.href);
      event.respondWith(waiting.promise.catch(offline));
      return;
    }
    const page = fetch(request);
    // Keep the worker running until the page arrives, so the shell's repeat request finds it.
    event.waitUntil(page.catch(() => {}));
    if (!shellAllowed(url)) {
      event.respondWith(page.catch(offline));
      return;
    }
    event.respondWith(
      Promise.race([page.then((res) => ({ res })), new Promise((resolve) => setTimeout(() => resolve(null), SHELL_AFTER_MS))])
        .then((won) => {
          if (won) return won.res;
          return caches.match(SHELL_URL).then((shell) => {
            if (!shell) return page;
            pending.set(url.href, { promise: page, at: Date.now() });
            // Forget it if the shell never asks (closed app), so memory stays small.
            setTimeout(() => { const p = pending.get(url.href); if (p && Date.now() - p.at >= 30000) pending.delete(url.href); }, 30000);
            return shell;
          });
        })
        .catch(offline),
    );
  }
});

/** Screens only: never sign-in links, API routes, images or files. */
function shellAllowed(url) {
  return !/^\/(api|auth|splash|_next)(\/|$)/.test(url.pathname) && !/\.[a-z0-9]+$/i.test(url.pathname);
}

// Workout reminders: the payload is { title, body, tag, url } (lib/workout-reminders.ts).
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Repd", {
      body: data.body || "",
      tag: data.tag || "workout-active",
      renotify: true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    }),
  );
});

// Tapping a notification focuses an open Repd window on the workout, or opens one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) return open.focus().then((w) => (w && w.url !== target.href ? w.navigate(target.href) : w)).catch(() => self.clients.openWindow(target.href));
      return self.clients.openWindow(target.href);
    }),
  );
});
