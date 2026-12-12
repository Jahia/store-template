import { describe, it, expect } from "vitest";
import { orderEntries } from "../src/components/forge/listOrder";

interface Entry {
  id: string;
  date: string;
  title: string;
}

const entry = (id: string, date: string, title: string): Entry => ({ id, date, title });

/** Counts how often the order reads each entry's title, the way the list reads a JCR property. */
function countingTitle() {
  const reads = new Map<string, number>();
  const read = (e: Entry): string => {
    reads.set(e.id, (reads.get(e.id) ?? 0) + 1);
    return e.title;
  };
  return { read, reads };
}

const date = (e: Entry): string => e.date;
const ids = (entries: Entry[]): string[] => entries.map((e) => e.id);

describe("orderEntries", () => {
  const entries = [
    entry("a", "2026-01-10", "Zebra"),
    entry("b", "2026-03-01", "Mango"),
    entry("c", "2026-01-10", "Apple"),
    entry("d", "", "Banana"),
  ];

  it("puts the newest release first, and orders entries released together by title", () => {
    expect(ids(orderEntries(entries, "recent", date, (e) => e.title))).toEqual(["b", "c", "a", "d"]);
  });

  it("orders by title A to Z on the name sort", () => {
    expect(ids(orderEntries(entries, "name", date, (e) => e.title))).toEqual(["c", "d", "b", "a"]);
  });

  it("does not change the list it orders", () => {
    const before = ids(entries);
    orderEntries(entries, "name", date, (e) => e.title);
    expect(ids(entries)).toEqual(before);
  });

  it("reads each title at most once, however many comparisons the sort makes", () => {
    // Every entry released the same day: the recent order falls back to the title on each comparison.
    const many = Array.from({ length: 500 }, (_, i) => entry(`m${i}`, "2026-01-01", `Module ${(i * 7919) % 500}`));
    for (const sort of ["recent", "name"] as const) {
      const { read, reads } = countingTitle();
      orderEntries(many, sort, date, read);
      expect(Math.max(...reads.values())).toBe(1);
      expect(reads.size).toBe(many.length);
    }
  });

  it("does not read a title when the release dates already decide the order", () => {
    const distinct = Array.from({ length: 50 }, (_, i) => entry(`m${i}`, `2026-01-${String(i + 1).padStart(2, "0")}`, `T${i}`));
    const { read, reads } = countingTitle();
    expect(ids(orderEntries(distinct, "recent", date, read))[0]).toBe("m49");
    expect(reads.size).toBe(0);
  });
});
