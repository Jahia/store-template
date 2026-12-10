import { describe, expect, it, vi } from "vitest";

// The facet helper imports the Jahia SSR engine library and the store settings at module load: stub them.
vi.mock("@jahia/javascript-modules-library", () => ({
  getChildNodes: (node: { children: unknown[] }, limit: number, offset: number, filter: (n: unknown) => boolean) =>
    node.children.filter(filter).slice(offset, offset + limit),
  server: { osgi: { getService: () => null }, render: { addCacheDependency: () => undefined } },
}));
vi.mock("../src/components/forge/forgeBranding", () => ({ forgeRootCategoryUuid: () => "root-uuid" }));

const { forgeCategoryOptions } = await import("../src/components/forge/forgeFacets");

function child(name: string, title: string, type = "jnt:category") {
  return {
    getPath: () => `/sites/systemsite/categories/${name}`,
    getIdentifier: () => `${name}-uuid`,
    getDisplayableName: () => title,
    isNodeType: (t: string) => t === type,
  };
}

describe("forgeCategoryOptions", () => {
  it("offers each category of a store rooted at the shared tree, except the module statuses", () => {
    const root = {
      children: [
        child("widgets", "Widgets"),
        child("module-statuses", "Module statuses"),
        child("notes", "Notes", "jnt:contentList"),
        child("seo", "SEO"),
      ],
    };
    const session = { getNodeByIdentifier: () => root };
    expect(forgeCategoryOptions("store", session as never).map((o) => o.name)).toEqual(["SEO", "Widgets"]);
  });

  it("offers no category, and logs why, when the root category cannot be read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const failure = new Error("item not found");
    const session = {
      getNodeByIdentifier: () => {
        throw failure;
      },
    };
    expect(forgeCategoryOptions("store", session as never)).toEqual([]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("root-uuid"), failure);
    warn.mockRestore();
  });
});
