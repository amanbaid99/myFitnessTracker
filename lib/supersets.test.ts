import { describe, expect, it } from "vitest";
import { changeSuperset, pairNext, pairNextRow, pairNextWarmup, pairRest, parseSupersets, supersetOrder, visibleSupersets } from "./supersets";
import type { Row } from "./session";
const pair = { first: "a", second: "b", restSec: 90 };
const row = (setNo: number, done = false, skipped = false) => ({ setNo, logged: done ? {} : null, skipped }) as Row;
describe("supersets", () => {
  it("rejects malformed, overlapping and self pairs without mutating input", () => {
    expect(parseSupersets([pair, { first: "b", second: "c", restSec: 90 }, { first: "x", second: "x", restSec: 10 }, { first: "d", second: "e", restSec: -1 }])).toEqual([pair]);
    expect(() => changeSuperset([pair], "c", "a", 90)).toThrow(/already/);
    expect(changeSuperset([pair], "a", "c", 60)).toEqual([{ first: "a", second: "c", restSec: 60 }]);
    expect(changeSuperset([pair], "b", null, 90)).toEqual([]);
    expect(pair.second).toBe("b");
  });
  it("keeps pairs adjacent and ordered while preserving every unrelated exercise", () => {
    expect(supersetOrder([2, 1, 0, 3], ["a", "b", "c", "d"], [pair])).toEqual([2, 0, 1, 3]);
    expect(visibleSupersets([pair], ["a"])).toEqual([]);
  });
  it("rests only after both rows, including reverse and out-of-order logging", () => {
    expect(pairRest(pair, [row(1, true)], [row(1)], 1)).toBeNull();
    expect(pairRest(pair, [row(1)], [row(1, true)], 1)).toBeNull();
    expect(pairRest(pair, [row(1, true)], [row(1, true)], 1)).toBe(90);
    expect(pairRest(pair, [row(2, true)], [row(1, true), row(2)], 2)).toBeNull();
    expect(pairRest(pair, [row(1, false, true)], [row(1, true)], 1)).toBe(90);
    expect(pairRest(pair, [row(2, true)], [row(1, true)], 2)).toBe(90);
  });
  it("points to the next working row without requiring equal counts or treating skips as sets", () => {
    expect(pairNext(pair, { a: [row(1, true), row(2)], b: [row(1), row(2)] })).toBe("b");
    expect(pairNext(pair, { a: [row(1, true), row(2)], b: [row(1, false, true)] })).toBe("a");
    expect(pairNext(pair, { a: [row(1, true)], b: [row(1, true)] })).toBeNull();
  });
});

it("keeps old-schema and failed optional metadata reads from blocking the logger", async()=>{
 const {getSupersets}=await import("./supersets");
 const db=(result:unknown,reject=false)=>({from:()=>({select:()=>({eq:()=>({maybeSingle:()=>reject?Promise.reject(Error("offline")):Promise.resolve(result)})})})}) as unknown as import("@supabase/supabase-js").SupabaseClient;
 expect(await getSupersets(db({data:null,error:{code:"42703"}}),"workout","old")).toEqual({available:false,pairs:[]});
 expect(await getSupersets(db(null,true),"routine","offline")).toEqual({available:false,pairs:[]});
 expect(await getSupersets(db({data:{supersets:null},error:null}),"workout","legacy")).toEqual({available:true,pairs:[]});
 expect(await getSupersets(db({data:{supersets:[pair]},error:null}),"workout","new")).toEqual({available:true,pairs:[pair]});
});

it("keeps group order and distinct A/B labels when an existing pair changes",async()=>{
 const {supersetLabel}=await import("./supersets");
 const pairs=[pair,{first:"c",second:"d",restSec:60}];
 expect(changeSuperset(pairs,"a","b",120)).toEqual([{...pair,restSec:120},pairs[1]]);
 expect(supersetLabel(pairs,"a")).toBe("A1");expect(supersetLabel(pairs,"d")).toBe("B2");
});

describe("pairNextRow", () => {
  const rows = (done: number, total: number, id: string) => Array.from({ length: total }, (_, i) => ({ key: `${id}${i + 1}`, setNo: i + 1, logged: i < done ? { id: "x" } : null, skipped: false }) as unknown as Row);
  it("alternates A1 and A2 by set number", () => {
    expect(pairNextRow(pair, { a: rows(1, 3, "a"), b: rows(0, 3, "b") })?.row.key).toBe("b1");
    expect(pairNextRow(pair, { a: rows(1, 3, "a"), b: rows(1, 3, "b") })?.row.key).toBe("a2");
  });
  it("finishes the longer exercise once the other is done", () => {
    expect(pairNextRow(pair, { a: rows(2, 2, "a"), b: rows(2, 4, "b") })?.row.key).toBe("b3");
  });
  it("is null when both are done", () => {
    expect(pairNextRow(pair, { a: rows(2, 2, "a"), b: rows(2, 2, "b") })).toBeNull();
  });
});

describe("pairNextWarmup", () => {
  const rows = (done: number, total: number, id: string) => Array.from({ length: total }, (_, i) => ({ key: `${id}${i + 1}`, setNo: i + 1, logged: i < done ? { id: "x" } : null, skipped: false }) as unknown as Row);
  const working = { a: rows(0, 3, "a"), b: rows(0, 3, "b") };
  it("alternates warm-ups between the pair", () => {
    expect(pairNextWarmup(pair, { a: rows(1, 2, "aw"), b: rows(0, 2, "bw") }, working)?.row.key).toBe("bw1");
    expect(pairNextWarmup(pair, { a: rows(1, 2, "aw"), b: rows(1, 2, "bw") }, working)?.row.key).toBe("aw2");
  });
  it("finishes the longer warm-up when the other has none left", () => {
    expect(pairNextWarmup(pair, { a: rows(1, 1, "aw"), b: rows(1, 3, "bw") }, working)?.row.key).toBe("bw2");
    expect(pairNextWarmup(pair, { a: rows(1, 2, "aw") }, working)?.row.key).toBe("aw2");
  });
  it("goes to the pair's first working set once both are warmed up", () => {
    expect(pairNextWarmup(pair, { a: rows(2, 2, "aw"), b: rows(1, 1, "bw") }, working)?.row.key).toBe("a1");
    expect(pairNextWarmup(pair, {}, { a: rows(1, 3, "a"), b: rows(0, 3, "b") })?.row.key).toBe("b1");
  });
});
