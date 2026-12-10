import { describe, expect, it } from "vitest";
import { platesPerSide, platesText } from "./plates";

describe("platesPerSide", () => {
  it("splits the weight off the bar into plates per side, heaviest first", () => {
    expect(platesPerSide(100, 20, "kg")).toEqual({ perSide: [25, 15], leftover: 0, belowBar: false });
    expect(platesPerSide(142.5, 20, "kg").perSide).toEqual([25, 25, 10, 1.25]);
    expect(platesPerSide(62.5, 20, "kg").perSide).toEqual([20, 1.25]);
  });

  it("uses pound plates for lb", () => {
    expect(platesPerSide(225, 45, "lb").perSide).toEqual([45, 45]);
    expect(platesPerSide(185, 45, "lb").perSide).toEqual([45, 25]);
  });

  it("handles the bar alone, a lighter bar and weights below the bar", () => {
    expect(platesPerSide(20, 20, "kg")).toEqual({ perSide: [], leftover: 0, belowBar: false });
    expect(platesPerSide(40, 15, "kg").perSide).toEqual([10, 2.5]);
    expect(platesPerSide(15, 20, "kg").belowBar).toBe(true);
    expect(platesPerSide(0, 20, "kg").belowBar).toBe(true);
  });

  it("reports what cannot be made exactly", () => {
    expect(platesPerSide(61, 20, "kg")).toEqual({ perSide: [20], leftover: 1, belowBar: false });
    expect(platesPerSide(136, 45, "lb").leftover).toBe(1);
  });
});

describe("platesText", () => {
  it("groups repeated plates", () => {
    expect(platesText([25, 25, 10, 1.25])).toBe("2 × 25 + 10 + 1.25");
    expect(platesText([20])).toBe("20");
    expect(platesText([])).toBe("Just the bar");
  });
});
