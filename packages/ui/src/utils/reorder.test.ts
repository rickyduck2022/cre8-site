import { describe, expect, it } from "vitest";
import { moveItem, reorderByDrop, swapAdjacent } from "./reorder";

describe("moveItem", () => {
  it("moves an item forward and backward without mutating the input", () => {
    const items = ["a", "b", "c", "d"];
    expect(moveItem(items, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(items, 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(items).toEqual(["a", "b", "c", "d"]);
  });

  it("is a no-op for the same index and clamps out-of-range targets", () => {
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 99)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, -5)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b"], 5, 0)).toEqual(["a", "b"]);
  });
});

describe("swapAdjacent", () => {
  it("swaps neighbours and stops at the edges", () => {
    expect(swapAdjacent(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(swapAdjacent(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(swapAdjacent(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(swapAdjacent(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });
});

describe("reorderByDrop", () => {
  it("inserts before or after the drop target", () => {
    const items = ["a", "b", "c", "d"];
    expect(reorderByDrop(items, "a", "c", "before")).toEqual(["b", "a", "c", "d"]);
    expect(reorderByDrop(items, "a", "c", "after")).toEqual(["b", "c", "a", "d"]);
    expect(reorderByDrop(items, "d", "a", "before")).toEqual(["d", "a", "b", "c"]);
    expect(reorderByDrop(items, "d", "a", "after")).toEqual(["a", "d", "b", "c"]);
  });

  it("ignores drops on itself or unknown items", () => {
    expect(reorderByDrop(["a", "b"], "a", "a", "after")).toEqual(["a", "b"]);
    expect(reorderByDrop(["a", "b"], "x", "a", "after")).toEqual(["a", "b"]);
  });
});
