import { describe, expect, it } from "vitest";
import { viewportStuck } from "./viewport";

const iphone = { standalone: true, portrait: true, screenHeight: 852 };

describe("viewportStuck", () => {
  it("spots a page height well short of the screen in the installed app", () => {
    expect(viewportStuck({ ...iphone, innerHeight: 690 })).toBe(true);
  });
  it("allows for the status bar", () => {
    expect(viewportStuck({ ...iphone, innerHeight: 852 })).toBe(false);
    expect(viewportStuck({ ...iphone, innerHeight: 793 })).toBe(false);
  });
  it("leaves the browser, landscape and missing values alone", () => {
    expect(viewportStuck({ ...iphone, standalone: false, innerHeight: 690 })).toBe(false);
    expect(viewportStuck({ ...iphone, portrait: false, innerHeight: 390 })).toBe(false);
    expect(viewportStuck({ ...iphone, innerHeight: 0 })).toBe(false);
  });
});
