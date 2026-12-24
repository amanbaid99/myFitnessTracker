import { describe, expect, it, vi } from "vitest";
import { handle, nudgePayload, payloadFor, type DueNudge, type DueReminder } from "./handler";

const SECRET = "s".repeat(64);
const env = { SUPABASE_URL: "https://db.example.com", SUPABASE_SERVICE_ROLE_KEY: "service" };
const row = (over: Partial<DueReminder> = {}): DueReminder => ({
  subscription_id: "sub1", endpoint: "https://push.example.com/1", p256dh: "k", auth: "a",
  user_id: "u1", workout_id: "w1", routine_name: "Push", active_at: "2026-12-07T09:00:00Z",
  stage: 1, idle_minutes: 20, ...over,
});
const req = (secret: string | null = SECRET, body = "{}") =>
  new Request("https://fn.example.com", { method: "POST", headers: secret ? { "x-webhook-secret": secret } : {}, body });

/** A fake PostgREST: the secret, the due rows, and a log of writes. */
function db(due: DueReminder[], restDue: unknown[] = [], nudgeDue: unknown[] = []) {
  const writes: { method: string; path: string; body?: string }[] = [];
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(`${env.SUPABASE_URL}/rest/v1/`, "");
    if (path === "rpc/workout_reminders_secret") return new Response(JSON.stringify(SECRET));
    if (path === "rpc/due_workout_reminders") return new Response(JSON.stringify(due));
    if (path === "rpc/take_due_rest_alerts") return new Response(JSON.stringify(restDue));
    if (path === "rpc/due_daily_nudges") return new Response(JSON.stringify(nudgeDue));
    writes.push({ method: init?.method ?? "GET", path, body: init?.body as string | undefined });
    return new Response("", { status: 201 });
  }) as unknown as typeof fetch;
  return { fetchFn, writes };
}
const quiet = () => {};

describe("workout-reminders handler", () => {
  it("rejects a missing or wrong secret", async () => {
    const { fetchFn } = db([]);
    const send = vi.fn();
    expect((await handle(req(null), env, send, fetchFn, quiet)).status).toBe(401);
    expect((await handle(req("x".repeat(64)), env, send, fetchFn, quiet)).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("is not configured without VAPID keys", async () => {
    const { fetchFn } = db([]);
    expect((await handle(req(), env, null, fetchFn, quiet)).status).toBe(500);
  });

  it("sends each due reminder and records it", async () => {
    const { fetchFn, writes } = db([row()]);
    const send = vi.fn(async () => 201);
    const res = await handle(req(), env, send, fetchFn, quiet);
    expect(await res.json()).toEqual({ due: 1, sent: 1, gone: 0, failed: 0 });
    expect(send).toHaveBeenCalledWith({ endpoint: "https://push.example.com/1", keys: { p256dh: "k", auth: "a" } }, payloadFor(row()));
    expect(writes).toHaveLength(1);
    expect(writes[0].path).toBe("workout_reminders");
    expect(JSON.parse(writes[0].body!)).toEqual({ subscription_id: "sub1", workout_id: "w1", user_id: "u1", active_at: "2026-12-07T09:00:00Z", stage: 1 });
  });

  it("removes devices the push service says are gone", async () => {
    const { fetchFn, writes } = db([row()]);
    const send = vi.fn(async () => { throw Object.assign(new Error("gone"), { statusCode: 410 }); });
    const res = await handle(req(), env, send, fetchFn, quiet);
    expect((await res.json()).gone).toBe(1);
    expect(writes).toEqual([{ method: "DELETE", path: "push_subscriptions?id=eq.sub1", body: undefined }]);
  });

  it("records nothing when a push fails, so the next run tries again", async () => {
    const { fetchFn, writes } = db([row()]);
    const send = vi.fn(async () => { throw new Error("network"); });
    const res = await handle(req(), env, send, fetchFn, quiet);
    expect((await res.json()).failed).toBe(1);
    expect(writes).toHaveLength(0);
  });

  it("builds the payload the service worker shows", () => {
    const p = JSON.parse(payloadFor(row({ stage: 2, routine_name: null })));
    expect(p).toMatchObject({ title: "Forgot to finish?", url: "/workout/w1", tag: "workout-active" });
  });
  it("sends rest alerts when asked for kind rest, without touching reminders", async () => {
    const restRow = { subscription_id: "sub1", endpoint: "https://push.example.com/1", p256dh: "k", auth: "a", workout_id: "w1", routine_name: "Upper 2" };
    const { fetchFn, writes } = db([row()], [restRow]);
    const send = vi.fn(async () => 201);
    const res = await handle(req(SECRET, JSON.stringify({ kind: "rest" })), env, send, fetchFn, quiet);
    expect(await res.json()).toEqual({ kind: "rest", due: 1, sent: 1, gone: 0, failed: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse((send.mock.calls[0] as unknown[])[1] as string)).toEqual({
      title: "Rest over", body: "Next set in Upper 2. Tap to go back.", tag: "rest-timer", url: "/workout/w1",
    });
    expect(writes).toHaveLength(0);
  });

  it("removes a gone device on a rest alert", async () => {
    const restRow = { subscription_id: "sub9", endpoint: "https://push.example.com/9", p256dh: "k", auth: "a", workout_id: "w1", routine_name: null };
    const { fetchFn, writes } = db([], [restRow]);
    const send = vi.fn(async () => { throw Object.assign(new Error("gone"), { statusCode: 404 }); });
    const res = await handle(req(SECRET, JSON.stringify({ kind: "rest" })), env, send, fetchFn, quiet);
    expect((await res.json()).gone).toBe(1);
    expect(writes).toEqual([{ method: "DELETE", path: "push_subscriptions?id=eq.sub9", body: undefined }]);
  });

  it("rejects a rest call with a wrong secret", async () => {
    const { fetchFn } = db([], []);
    const send = vi.fn();
    expect((await handle(req("x".repeat(64), JSON.stringify({ kind: "rest" })), env, send, fetchFn, quiet)).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  const nudge = (over: Partial<DueNudge> = {}): DueNudge => ({
    subscription_id: "sub1", endpoint: "https://push.example.com/1", p256dh: "k", auth: "a",
    user_id: "u1", local_day: "2026-12-24", name: "Aman", routine_name: "Push", exercise_count: 5, ...over,
  });

  it("sends daily nudges when asked for kind nudge, and logs each once", async () => {
    const { fetchFn, writes } = db([row()], [], [nudge()]);
    const send = vi.fn(async () => 201);
    const res = await handle(req(SECRET, '{"kind":"nudge"}'), env, send, fetchFn, quiet);
    expect(await res.json()).toEqual({ kind: "nudge", due: 1, sent: 1, gone: 0, failed: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ endpoint: "https://push.example.com/1", keys: { p256dh: "k", auth: "a" } }, nudgePayload(nudge()));
    expect(JSON.parse(nudgePayload(nudge()))).toMatchObject({ title: "Morning, Aman", url: "/", tag: "daily-nudge" });
    expect(writes).toEqual([{ method: "POST", path: "daily_nudges", body: JSON.stringify({ subscription_id: "sub1", user_id: "u1", local_day: "2026-12-24" }) }]);
  });

  it("removes a gone device and logs nothing for a failed nudge", async () => {
    const gone = db([], [], [nudge()]);
    await handle(req(SECRET, '{"kind":"nudge"}'), env, vi.fn(async () => 410), gone.fetchFn, quiet);
    expect(gone.writes).toEqual([{ method: "DELETE", path: "push_subscriptions?id=eq.sub1", body: undefined }]);
    const failed = db([], [], [nudge()]);
    const res = await handle(req(SECRET, '{"kind":"nudge"}'), env, vi.fn(async () => 500), failed.fetchFn, quiet);
    expect((await res.json()).failed).toBe(1);
    expect(failed.writes).toEqual([]);
  });
});
