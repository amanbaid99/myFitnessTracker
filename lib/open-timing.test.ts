import { describe, expect, it } from "vitest";
import { openTiming } from "./open-timing";

const base = { responseStart: 2400.4, domInteractive: 2900.6, mounted: 3500, shellShown: true, controlled: true, standalone: true, path: "/history/0b1c-uuid", navigationType: "navigate" };

describe("Slow app open report", () => {
  it("skips quick opens", () => {
    expect(openTiming({ ...base, mounted: 1500 })).toBeNull();
  });
  it("rounds timings and keeps only the screen, never an id", () => {
    expect(openTiming(base)).toEqual({ response_ms: 2400, interactive_ms: 2901, mounted_ms: 3500, shell_shown: true, sw_controlled: true, standalone: true, screen: "/history", navigation: "navigate" });
    expect(openTiming({ ...base, path: "/", responseStart: null })?.screen).toBe("/");
    expect(openTiming({ ...base, responseStart: null })?.response_ms).toBeNull();
  });
});
