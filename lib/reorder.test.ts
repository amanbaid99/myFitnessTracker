import { describe, expect, it } from "vitest";
import { dropIndex, moveIndex, reorderSlots, sortOrderUpdates } from "./reorder";

describe("moveIndex", () => {
  it("moves an item down and up", () => {
    expect(moveIndex(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveIndex(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
  });
  it("clamps the target and ignores a bad source", () => {
    expect(moveIndex(["a", "b"], 0, 9)).toEqual(["b", "a"]);
    expect(moveIndex(["a", "b"], 5, 0)).toEqual(["a", "b"]);
  });
});

describe("dropIndex", () => {
  const centers = [25, 75, 125, 175];
  it("stays put for a small nudge", () => {
    expect(dropIndex(centers, 1, 10)).toBe(1);
    expect(dropIndex(centers, 1, -10)).toBe(1);
  });
  it("passes a row once its middle is crossed", () => {
    expect(dropIndex(centers, 0, 51)).toBe(1);
    expect(dropIndex(centers, 0, 140)).toBe(2);
    expect(dropIndex(centers, 3, -200)).toBe(0);
    expect(dropIndex(centers, 0, 500)).toBe(3);
  });
});

describe("sortOrderUpdates", () => {
  const items = [
    { id: "a", sortOrder: 1 },
    { id: "b", sortOrder: 2 },
    { id: "c", sortOrder: 5 },
  ];
  it("reuses the day's sort values and returns only changed rows", () => {
    expect(sortOrderUpdates(items, ["c", "a", "b"])).toEqual([
      { id: "c", sortOrder: 1 },
      { id: "a", sortOrder: 2 },
      { id: "b", sortOrder: 5 },
    ]);
    expect(sortOrderUpdates(items, ["a", "b", "c"])).toEqual([]);
  });
  it("renumbers when sort values clash", () => {
    const clash = [
      { id: "a", sortOrder: 1 },
      { id: "b", sortOrder: 1 },
    ];
    expect(sortOrderUpdates(clash, ["b", "a"])).toEqual([{ id: "a", sortOrder: 2 }]);
  });
  it("rejects a list that drops or repeats an exercise", () => {
    expect(() => sortOrderUpdates(items, ["a", "b"])).toThrow();
    expect(() => sortOrderUpdates(items, ["a", "a", "b"])).toThrow();
  });
});

describe("reorderSlots", () => {
  const slots = [{ id: "a", n: 1 }, { id: "b", n: 2 }, { id: "c", n: 3 }];
  it("puts a custom workout's slots in the saved order and keeps their fields", () => {
    expect(reorderSlots(slots, ["c", "a", "b"])).toEqual([{ id: "c", n: 3 }, { id: "a", n: 1 }, { id: "b", n: 2 }]);
  });
  it("keeps slots the sheet did not list in place", () => {
    expect(reorderSlots(slots, ["c", "a"]).map((s) => s.id)).toEqual(["c", "b", "a"]);
  });
  it("refuses an order that repeats a slot", () => {
    expect(() => reorderSlots(slots, ["a", "a", "b"])).toThrow();
  });
});
