import { describe, expect, it } from "vitest";
import { activeNotice, base64UrlToBytes, elapsedLabel, pushSupport, reminderNotice, WORKOUT_NOTIFICATION_TAG } from "./workout-reminders";

describe("activeNotice", () => {
  it("names the workout, start time and sets", () => {
    const start = new Date(2026, 11, 7, 9, 5).toISOString();
    const n = activeNotice({ workoutId: "w1", name: "Push", startedAt: start, setsLogged: 3 });
    expect(n.title).toBe("Push in progress");
    expect(n.body).toBe("Started 09:05 · 3 sets logged. Tap to go back.");
    expect(n.url).toBe("/workout/w1");
    expect(n.tag).toBe(WORKOUT_NOTIFICATION_TAG);
  });
  it("leaves out the set count when it is not known", () => {
    const start = new Date(2026, 11, 7, 18, 30).toISOString();
    expect(activeNotice({ workoutId: "w1", name: "Legs", startedAt: start }).body).toBe("Started 18:30. Tap to go back.");
  });
  it("uses the singular for one set and a fallback name", () => {
    const n = activeNotice({ workoutId: "w1", name: "", startedAt: new Date().toISOString(), setsLogged: 1 });
    expect(n.title).toBe("Workout in progress");
    expect(n.body).toContain("1 set logged");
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
