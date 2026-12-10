import { describe, expect, it, vi } from "vitest";

// The facet helper imports the Jahia SSR engine library and the store settings at module load: stub them.
vi.mock("@jahia/javascript-modules-library", () => ({
  getChildNodes: (
    node: { children: unknown[] },
    limit: number,
    offset: number,
    filter: (n: unknown) => boolean,
  ) => node.children.filter(filter).slice(offset, offset + limit),
  server: {
    osgi: { getService: () => null },
    render: { addCacheDependency: () => undefined },
  },
}));
vi.mock("../src/components/forge/forgeBranding", () => ({
  forgeRootCategoryUuid: () => "root-uuid",
}));

const { forgeCategoryOptions } =
  await import("../src/components/forge/forgeFacets");

function category(name: string, title: string) {
  return {
    getPath: () => `/sites/systemsite/categories/${name}`,
    getIdentifier: () => `${name}-uuid`,
    getDisplayableName: () => title,
    isNodeType: (type: string) => type === "jnt:category",
  };
}

describe("forgeCategoryOptions", () => {
  it("offers each category of a store rooted at the shared tree, except the module statuses", () => {
    const root = {
      children: [
        category("widgets", "Widgets"),
        category("module-statuses", "Module statuses"),
        category("seo", "SEO"),
      ],
    };
    const session = { getNodeByIdentifier: () => root };
    expect(
      forgeCategoryOptions("store", session as never).map((o) => o.name),
    ).toEqual(["SEO", "Widgets"]);
  });
});
