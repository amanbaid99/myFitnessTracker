import { afterEach, describe, expect, it, vi } from "vitest";

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  capture: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: posthog }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** A browser just good enough for initAnalytics: the real site, loaded and idle. */
function fakeBrowser() {
  vi.stubGlobal("window", {
    location: { hostname: "my-fitness-tracker-tan.vercel.app" },
    requestIdleCallback: (fn: () => void) => fn(),
    addEventListener: () => {},
  });
  vi.stubGlobal("document", { readyState: "complete" });
}

describe("crash reports", () => {
  it("turns on PostHog error tracking and sends caught errors with their screen", async () => {
    fakeBrowser();
    const { initAnalytics, captureError } = await import("./analytics");
    const boom = new Error("boom");
    captureError(boom, "tabs"); // before PostHog has loaded: waits in the queue
    initAnalytics();
    await vi.waitFor(() => expect(posthog.captureException).toHaveBeenCalled());
    expect(posthog.init.mock.calls[0][1]).toMatchObject({ capture_exceptions: true });
    expect(posthog.captureException).toHaveBeenCalledWith(boom, { screen: "tabs" });
  });

  it("never throws, even if PostHog does", async () => {
    fakeBrowser();
    posthog.captureException.mockImplementationOnce(() => {
      throw new Error("posthog down");
    });
    const { initAnalytics, captureError } = await import("./analytics");
    initAnalytics();
    await vi.waitFor(() => expect(posthog.init).toHaveBeenCalled());
    expect(() => captureError(new Error("x"), "global")).not.toThrow();
  });
});
