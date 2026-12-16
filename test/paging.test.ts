import { describe, it, expect } from "vitest";
import {
  modulesPageSize,
  pageOf,
  VERSIONS_PAGE_PARAM,
  VERSIONS_PAGE_SIZE,
} from "../src/components/forge/paging";

const numbers = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

describe("pageOf", () => {
  it("returns the first page when no page is asked for", () => {
    const page = pageOf(numbers(45), null, 20);
    expect(page.items).toEqual(numbers(20));
    expect(page).toMatchObject({ page: 1, pages: 3, total: 45, from: 1, to: 20 });
  });

  it("returns the asked page, the last one partial", () => {
    expect(pageOf(numbers(45), "2", 20)).toMatchObject({ page: 2, from: 21, to: 40 });
    const last = pageOf(numbers(45), "3", 20);
    expect(last.items).toEqual([41, 42, 43, 44, 45]);
    expect(last).toMatchObject({ page: 3, from: 41, to: 45 });
  });

  it("never returns more than one page of items", () => {
    expect(pageOf(numbers(200), "1", 20).items).toHaveLength(20);
    expect(pageOf(numbers(200), "10", 20).items).toHaveLength(20);
  });

  it("falls back to the nearest page for a page out of range or not a number", () => {
    expect(pageOf(numbers(45), "0", 20).page).toBe(1);
    expect(pageOf(numbers(45), "-3", 20).page).toBe(1);
    expect(pageOf(numbers(45), "999999", 20).page).toBe(3);
    expect(pageOf(numbers(45), "abc", 20).page).toBe(1);
    expect(pageOf(numbers(45), "", 20).page).toBe(1);
    expect(pageOf(numbers(45), undefined, 20).page).toBe(1);
  });

  it("has one empty page when there is nothing to show", () => {
    expect(pageOf([], "4", 20)).toMatchObject({ items: [], page: 1, pages: 1, total: 0, from: 0, to: 0 });
  });

  it("does not change the list it pages", () => {
    const items = numbers(30);
    pageOf(items, "2", 20);
    expect(items).toEqual(numbers(30));
  });
});

describe("versions popup paging", () => {
  it("shows at most 20 versions per page, selected by the `versions` parameter", () => {
    expect(VERSIONS_PAGE_SIZE).toBe(20);
    expect(VERSIONS_PAGE_PARAM).toBe("versions");
  });
});

describe("storefront list paging", () => {
  it("shows 50 modules per page when the list stores no page size above 0", () => {
    expect(modulesPageSize(undefined)).toBe(50);
    expect(modulesPageSize(null)).toBe(50);
    expect(modulesPageSize(0)).toBe(50);
    expect(modulesPageSize(-1)).toBe(50);
  });

  it("shows the page size that the list stores", () => {
    expect(modulesPageSize(1)).toBe(1);
    expect(modulesPageSize(9)).toBe(9);
  });
});
