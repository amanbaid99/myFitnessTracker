import { describe, expect, it } from "vitest";
import { activeNotice, nudgeNotice, NUDGE_NOTIFICATION_TAG, restAlertTarget, restNotice, REST_NOTIFICATION_TAG, base64UrlToBytes, elapsedLabel, pushSupport, reminderNotice, WORKOUT_NOTIFICATION_TAG } from "./workout-reminders";

describe("activeNotice", () => {
  it("names the workout and start time, with a timestamp", () => {
    const start = new Date(2026, 11, 7, 9, 5).toISOString();
    const n = activeNotice({ workoutId: "w1", name: "Push", startedAt: start });
    expect(n.title).toBe("Push in progress");
    expect(n.body).toBe("Started 09:05. Tap to go back.");
    expect(n.url).toBe("/workout/w1");
    expect(n.tag).toBe(WORKOUT_NOTIFICATION_TAG);
    expect(n.timestamp).toBe(Date.parse(start));
  });
  it("falls back to a plain name", () => {
    expect(activeNotice({ workoutId: "w1", name: "", startedAt: new Date().toISOString() }).title).toBe("Workout in progress");
  });
});

describe("reminderNotice", () => {
  it("first reminder mentions the quiet minutes", () => {
    const n = reminderNotice({ workoutId: "w1", name: "Legs", stage: 1, idleMinutes: 20 });
    expect(n.title).toBe("Still training?");
    expect(n.body).toBe("No new sets in Legs for 20 min. Tap to log a set or finish.");
    expect(n.url).toBe("/workout/w1");
  });
  it("second reminder asks to finish, with a fallback name", () => {
    const n = reminderNotice({ workoutId: "w1", name: null, stage: 2, idleMinutes: 20 });
    expect(n.title).toBe("Forgot to finish?");
    expect(n.body).toBe("Your workout is still open. Finish it so your history and streak stay right.");
  });
  it("never uses em dashes", () => {
    for (const stage of [1, 2] as const) {
      const n = reminderNotice({ workoutId: "w", name: "Push", stage, idleMinutes: 15 });
      expect(`${n.title}${n.body}`).not.toContain("—");
    }
  });
});

describe("elapsedLabel", () => {
  const start = "2026-12-07T09:00:00Z";
  const at = (s: number) => new Date(start).getTime() + s * 1000;
  it("formats minutes and hours", () => {
    expect(elapsedLabel(start, at(65))).toBe("1:05");
    expect(elapsedLabel(start, at(3725))).toBe("1:02:05");
  });
  it("never goes negative", () => {
    expect(elapsedLabel(start, at(-30))).toBe("0:00");
  });
});

describe("base64UrlToBytes", () => {
  it("decodes URL-safe base64 without padding", () => {
    expect(Array.from(base64UrlToBytes("-_8"))).toEqual([251, 255]);
    expect(Array.from(base64UrlToBytes("AQID"))).toEqual([1, 2, 3]);
  });
});

describe("pushSupport", () => {
  const base = { hasPush: true, hasNotification: true, ios: false, standalone: false, publicKey: "k" };
  it("is ok on a normal browser", () => expect(pushSupport(base)).toBe("ok"));
  it("needs the key", () => expect(pushSupport({ ...base, publicKey: undefined })).toBe("not-configured"));
  it("needs the Home Screen app on iOS", () => {
    expect(pushSupport({ ...base, ios: true })).toBe("needs-install");
    expect(pushSupport({ ...base, ios: true, standalone: true })).toBe("ok");
  });
  it("reports missing APIs", () => expect(pushSupport({ ...base, hasPush: false })).toBe("unsupported"));
});

describe("restNotice", () => {
  it("names the workout and has its own tag", () => {
    const n = restNotice({ workoutId: "w1", name: "Upper 2" });
    expect(n).toEqual({ title: "Rest over", body: "Next set in Upper 2. Tap to go back.", tag: REST_NOTIFICATION_TAG, url: "/workout/w1" });
    expect(n.tag).not.toBe(WORKOUT_NOTIFICATION_TAG);
  });
  it("works without a name", () => {
    expect(restNotice({ workoutId: "w1", name: null }).body).toBe("Time for your next set. Tap to go back.");
  });
});

describe("restAlertTarget", () => {
  const now = 1_000_000;
  it("holds the end time of a running rest", () => {
    expect(restAlertTarget({ endsAt: now + 90_000 }, now, true)).toBe(now + 90_000);
    expect(restAlertTarget({ endsAt: now + 2_000 }, now, false)).toBe(now + 2_000);
  });
  it("is cleared when there is no rest, it is paused or already over", () => {
    expect(restAlertTarget(null, now, false)).toBeNull();
    expect(restAlertTarget({ endsAt: now + 60_000, pausedLeft: 60 }, now, false)).toBeNull();
    expect(restAlertTarget({ endsAt: now - 1 }, now, false)).toBeNull();
  });
  it("hands over to the in-app beep near the end while on screen", () => {
    expect(restAlertTarget({ endsAt: now + 3_000 }, now, true)).toBeNull();
  });
});

describe("nudgeNotice", () => {
  const base = { name: "Aman Baid", routineName: "Push", exerciseCount: 5, day: "2026-12-24" };
  it("is personal, names the next day and opens Today", () => {
    const n = nudgeNotice(base);
    expect(n.title).toBe("Morning, Aman");
    expect(n.body).toContain("Push");
    expect(n.url).toBe("/");
    expect(n.tag).toBe(NUDGE_NOTIFICATION_TAG);
  });
  it("rotates its line by date and repeats every three days", () => {
    const bodies = ["2026-12-24", "2026-12-25", "2026-12-26"].map((day) => nudgeNotice({ ...base, day }).body);
    expect(new Set(bodies).size).toBe(3);
    expect(nudgeNotice({ ...base, day: "2026-12-27" }).body).toBe(bodies[0]);
    expect(bodies.some((b) => b.includes("5 exercises"))).toBe(true);
  });
  it("works without a name, a plan or exercises", () => {
    const n = nudgeNotice({ name: null, routineName: null, exerciseCount: null, day: "2026-12-24" });
    expect(n.title).toBe("Good morning");
    expect(n.body.length).toBeGreaterThan(0);
    expect(nudgeNotice({ ...base, exerciseCount: 1, day: "2026-12-25" }).body + nudgeNotice({ ...base, exerciseCount: 1, day: "2026-12-26" }).body + nudgeNotice({ ...base, exerciseCount: 1, day: "2026-12-24" }).body).toContain("1 exercise,");
  });
  it("uses no em dashes", () => {
    for (const day of ["2026-12-24", "2026-12-25", "2026-12-26"]) {
      for (const n of [nudgeNotice({ ...base, day }), nudgeNotice({ name: null, routineName: null, exerciseCount: null, day })]) expect(n.title + n.body).not.toContain("\u2014");
    }
  });
});
