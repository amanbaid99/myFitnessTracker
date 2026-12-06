import { describe, expect, it } from "vitest";
import { deferred } from "./deferred";

describe("deferred", () => {
  it("queues calls until ready, then runs them in order", () => {
    const d = deferred<string[]>();
    const log: string[] = [];
    d.run((t) => t.push("a"));
    d.run((t) => t.push("b"));
    expect(d.pending).toBe(2);
    d.resolve(log);
    expect(log).toEqual(["a", "b"]);
    d.run((t) => t.push("c"));
    expect(log).toEqual(["a", "b", "c"]);
    expect(d.ready).toBe(true);
  });

  it("keeps the queue short", () => {
    const d = deferred<number[]>(2);
    for (let i = 0; i < 5; i++) d.run((t) => t.push(i));
    const out: number[] = [];
    d.resolve(out);
    expect(out).toEqual([0, 1]);
  });

  it("drops everything after close", () => {
    const d = deferred<string[]>();
    const log: string[] = [];
    d.run((t) => t.push("a"));
    d.close();
    d.resolve(log);
    d.run((t) => t.push("b"));
    expect(log).toEqual([]);
  });

  it("carries on past a failing call", () => {
    const d = deferred<string[]>();
    const log: string[] = [];
    d.run(() => { throw new Error("boom"); });
    d.run((t) => t.push("ok"));
    d.resolve(log);
    expect(log).toEqual(["ok"]);
  });
});
