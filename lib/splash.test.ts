import { describe, expect, it } from "vitest";
import { isSplashSize, logoSvg, splashColors, splashImages } from "./splash";

describe("splashImages", () => {
  it("links one image per iPhone screen in the given theme", () => {
    const links = splashImages({ base: "light", accent: "blue" });
    expect(links).toHaveLength(13);
    expect(links[0]).toEqual({
      url: "/splash?theme=light.blue&w=1320&h=2868",
      media: "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
    });
    expect(new Set(links.map((l) => l.media)).size).toBe(13);
  });
});

describe("isSplashSize", () => {
  it("allows only real iPhone pixel sizes", () => {
    expect(isSplashSize(1179, 2556)).toBe(true);
    expect(isSplashSize(828, 1792)).toBe(true);
    expect(isSplashSize(5000, 5000)).toBe(false);
    expect(isSplashSize(2556, 1179)).toBe(false);
  });
});

describe("splashColors", () => {
  it("uses the base colour and the accent shade for that base", () => {
    expect(splashColors({ base: "dark", accent: "yellow" })).toEqual({ background: "#0c0c0d", logo: "#f2d24b" });
    expect(splashColors({ base: "light", accent: "green" })).toEqual({ background: "#f7f7f5", logo: "#147a3a" });
  });
});

describe("logoSvg", () => {
  it("draws the mark in one colour with no background square", () => {
    const svg = logoSvg("#123456");
    expect(svg).toContain('stroke="#123456"');
    expect(svg).not.toContain('width="512"');
  });
});
