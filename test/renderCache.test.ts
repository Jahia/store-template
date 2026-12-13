import { describe, it, expect, vi } from "vitest";

const addCacheDependency = vi.fn();
vi.mock("@jahia/javascript-modules-library", () => ({
  server: { render: { addCacheDependency } },
}));

const {
  DETAIL_CACHE_PROPERTIES,
  LIST_CACHE_PROPERTIES,
  addSubtreeCacheDependency,
  subtreePattern,
} = await import("../src/components/forge/renderCache");

// Jahia matches these patterns against the whole node path (Java String.matches).
const matchesWholePath = (pattern: string, path: string): boolean =>
  new RegExp(`^(?:${pattern})$`).test(path);

describe("subtreePattern", () => {
  const entry = "/sites/store/contents/modules-repository/my.module (beta)";

  it("matches the nodes below the entry", () => {
    const pattern = subtreePattern(entry);
    expect(matchesWholePath(pattern, `${entry}/1.0.0`)).toBe(true);
    expect(matchesWholePath(pattern, `${entry}/screenshots/home.png`)).toBe(true);
  });

  it("matches only that entry, with its name taken as typed", () => {
    const pattern = subtreePattern(entry);
    expect(matchesWholePath(pattern, "/sites/store/contents/modules-repository/myXmodule (beta)/1.0.0")).toBe(false);
    expect(matchesWholePath(pattern, `${entry}-other/1.0.0`)).toBe(false);
    expect(matchesWholePath(pattern, "/sites/store/contents/modules-repository/other/1.0.0")).toBe(false);
  });
});

describe("addSubtreeCacheDependency", () => {
  it("registers the entry subtree with the render context", () => {
    const renderContext = {};
    addSubtreeCacheDependency("/sites/store/contents/modules-repository/forms", renderContext as never);
    expect(addCacheDependency).toHaveBeenCalledWith(
      { flushOnPathMatchingRegexp: "/sites/store/contents/modules-repository/forms/.*" },
      renderContext,
    );
  });
});

describe("render cache settings", () => {
  it("caches the detail page per user for a bounded time", () => {
    expect(DETAIL_CACHE_PROPERTIES["cache.perUser"]).toBe("true");
    expect(Number(DETAIL_CACHE_PROPERTIES["cache.expiration"])).toBeGreaterThan(0);
  });

  it("caches each page of the detail page's versions popup apart", () => {
    expect(DETAIL_CACHE_PROPERTIES["cache.requestParameters"]).toBe("versions");
  });

  it("caches the module list per filter, sort and page for a bounded time", () => {
    expect(LIST_CACHE_PROPERTIES["cache.requestParameters"]).toBe("src_terms,status,category,sort,page");
    expect(Number(LIST_CACHE_PROPERTIES["cache.expiration"])).toBeGreaterThan(0);
  });
});
