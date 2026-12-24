import { describe, expect, it } from "vitest";
import { trendDomain } from "./chart";

describe("trendDomain", () => {
  it("adds a unit either side on whole numbers", () => {
    expect(trendDomain([75.2, 76.1])).toEqual([74, 78]);
  });
  it("respects a floor and never collapses", () => {
    expect(trendDomain([0.2, 0.4], 0)).toEqual([0, 2]);
    expect(trendDomain([5])).toEqual([4, 6]);
  });
});
