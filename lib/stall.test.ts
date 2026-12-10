import { describe, expect, it } from "vitest";
import { deloadWeight, isStalled, sessionsSinceBest } from "./stall";

describe("sessionsSinceBest", () => {
  it("counts sessions in a row with no new best", () => {
    expect(sessionsSinceBest([100, 104, 103, 104, 102])).toBe(3);
    expect(isStalled([100, 104, 103, 104, 102])).toBe(true);
  });

  it("resets on a new best", () => {
    expect(sessionsSinceBest([100, 101, 101, 106])).toBe(0);
    expect(sessionsSinceBest([100, 100, 100, 106, 105])).toBe(1);
  });

  it("needs at least four sessions", () => {
    expect(sessionsSinceBest([100, 99, 98])).toBe(0);
    expect(isStalled([100, 99, 98])).toBe(false);
  });

  it("ignores gains under half a percent as noise", () => {
    expect(sessionsSinceBest([100, 100.2, 100.4, 100.1])).toBe(3);
  });
});

describe("deloadWeight", () => {
  it("takes about 10% off, rounded down to the weight step", () => {
    expect(deloadWeight(100, 2.5)).toBe(90);
    expect(deloadWeight(80, 2.5)).toBe(70);
    expect(deloadWeight(60, 7.5)).toBe(52.5);
  });

  it("never goes below one step", () => {
    expect(deloadWeight(2.5, 2.5)).toBe(2.5);
  });
});

describe("stallCounts", () => {
  it("keeps only stalled exercises", async () => {
    const { stallCounts } = await import("./stall");
    expect(stallCounts(new Map([["a", [100, 104, 103, 104, 102]], ["b", [100, 110, 120, 130]]]))).toEqual({ a: 3 });
  });
});
