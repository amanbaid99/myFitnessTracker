/**
 * Holds calls for something that loads later (analytics, lib/analytics.ts).
 * Calls made before it is ready wait in a short queue and run in order once
 * it arrives; after close() everything is dropped. A failing call never
 * stops the others.
 */
export function deferred<T>(max = 100) {
  let target: T | null = null;
  let closed = false;
  const queue: ((t: T) => void)[] = [];
  const safe = (fn: (t: T) => void, t: T) => {
    try {
      fn(t);
    } catch {
      /* ignore */
    }
  };
  return {
    run(fn: (t: T) => void) {
      if (closed) return;
      if (target) safe(fn, target);
      else if (queue.length < max) queue.push(fn);
    },
    resolve(t: T) {
      if (closed || target) return;
      target = t;
      for (const fn of queue.splice(0)) safe(fn, t);
    },
    close() {
      closed = true;
      queue.length = 0;
    },
    get ready() {
      return target !== null;
    },
    get pending() {
      return queue.length;
    },
  };
}
