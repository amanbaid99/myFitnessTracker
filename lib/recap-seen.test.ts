import { describe, expect, it } from "vitest";
import { isNewRecap, recapRowLabel, withSeen } from "./recap-seen";

const seen = { since: "2026-12-10T00:00:00Z", ids: ["opened"] };

describe("recap labels in History", () => {
  it("counts a ready recap as new only after tracking started and before it is opened", () => {
    expect(isNewRecap("ready", { id: "a", endedAt: "2026-12-12T10:00:00Z" }, seen)).toBe(true);
    expect(isNewRecap("ready", { id: "opened", endedAt: "2026-12-12T10:00:00Z" }, seen)).toBe(false);
    expect(isNewRecap("ready", { id: "old", endedAt: "2026-12-01T10:00:00Z" }, seen)).toBe(false);
    expect(isNewRecap("pending", { id: "a", endedAt: "2026-12-12T10:00:00Z" }, seen)).toBe(false);
    expect(isNewRecap("ready", { id: "a", endedAt: "2026-12-12T10:00:00Z" }, null)).toBe(false);
  });
  it("labels news and exceptions, not every ready recap", () => {
    expect(recapRowLabel("ready", true)).toBe("Recap ready");
    expect(recapRowLabel("ready", false)).toBeNull();
    expect(recapRowLabel("pending", false)).toBe("Recap on its way");
    expect(recapRowLabel("none", false)).toBe("No recap");
    expect(recapRowLabel(null, false)).toBeNull();
  });
  it("remembers opened recaps once each and keeps the list short", () => {
    expect(withSeen(seen, "opened")).toBe(seen);
    expect(withSeen(seen, "b").ids).toEqual(["opened", "b"]);
    let s = { since: seen.since, ids: [] as string[] };
    for (let i = 0; i < 250; i++) s = withSeen(s, `w${i}`);
    expect(s.ids).toHaveLength(200);
    expect(s.ids.at(-1)).toBe("w249");
  });
});
