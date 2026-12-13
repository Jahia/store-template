import { describe, expect, it, vi } from "vitest";

// The status helpers import the Jahia SSR engine library at module load: stub it.
const queryPages = vi.fn();
const addCacheDependency = vi.fn();
vi.mock("@jahia/javascript-modules-library", () => ({
  getChildNodes: (node: { children: unknown[] }, limit: number) => node.children.slice(0, limit),
  getNodesByJCRQuery: (...args: unknown[]) => queryPages(...args),
  buildNodeUrl: (node: { path: string }) => `/cms/render/live/en${node.path}.html`,
  server: { render: { addCacheDependency } },
}));

const { definitionHtml, editorStatuses, forgeStatuses, shownForgeStatus } = await import(
  "../src/components/forge/forgeStatuses"
);
const { statusGuideUrl } = await import("../src/components/forge/statusGuide");

const LIST = "/sites/store/contents/module-statuses";

function node(name: string, props: Record<string, string>, types: string[] = ["jnt:forgeModuleStatus"]) {
  return {
    getName: () => name,
    isNodeType: (type: string) => types.includes(type),
    hasProperty: (prop: string) => prop in props,
    getProperty: (prop: string) => ({ getString: () => props[prop] }),
  };
}

const renderContext = { getSite: () => ({ getPath: () => "/sites/store" }) };

function read(children: unknown[] | null) {
  const session = {
    nodeExists: (path: string) => children !== null && path === LIST,
    getNode: (path: string) => (path === LIST && children !== null ? { children } : vi.fn()()),
  };
  return forgeStatuses(session as never, renderContext as never);
}

const supported = node("supported", { "jcr:title": "Supported", summary: "Officially supported.", definition: "<p>Built by Jahia.</p>" });
const reviewed = node("community-reviewed", { "jcr:title": "Community (reviewed)" });

describe("forgeStatuses", () => {
  it("reads the statuses of the store in order, and skips other nodes", () => {
    expect(read([supported, node("notes", {}, ["jnt:text"]), reviewed])).toEqual([
      { value: "supported", label: "Supported", summary: "Officially supported.", definition: "<p>Built by Jahia.</p>" },
      { value: "community-reviewed", label: "Community (reviewed)", summary: "", definition: "" },
    ]);
  });

  it("gives no status, and logs nothing, when the store has no status list", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(read(null)).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it.each([["exists", [supported]], ["is missing", null]])("depends on the status list in the cache when it %s", (_, children) => {
    addCacheDependency.mockClear();
    read(children);
    expect(addCacheDependency).toHaveBeenCalledWith({ flushOnPathMatchingRegexp: `${LIST}.*` }, renderContext);
  });
});

describe("definitionHtml", () => {
  it("keeps the lists of a rich-text definition and removes a script", () => {
    expect(definitionHtml("<ul><li>One</li></ul><script>alert(1)</script>")).toBe("<ul><li>One</li></ul>");
  });

  it("gives no HTML for a cleared field, so the page shows the short definition", () => {
    expect(definitionHtml("<p>&nbsp;</p>")).toBe("");
  });
});

describe("shown and editor statuses", () => {
  const statuses = read([supported, reviewed]);

  it("finds the status of a capitalized value, and shows an unknown value with a capital first letter", () => {
    expect(shownForgeStatus(statuses, "Supported").value).toBe("supported");
    expect(shownForgeStatus(statuses, "prereleased").label).toBe("Prereleased");
  });

  it("offers each status in the editor, then a stored value that no status matches", () => {
    expect(editorStatuses(statuses, "prereleased").map((s) => s.value)).toEqual([
      "supported",
      "community-reviewed",
      "prereleased",
    ]);
    expect(editorStatuses(statuses, "Supported")).toBe(statuses);
    expect(editorStatuses(statuses, "")).toBe(statuses);
  });
});

describe("statusGuideUrl", () => {
  const site = { getPath: () => "/sites/store", getSession: () => ({}) };

  it("links to the page of the site on the statuses template, and to none when the site has no such page", () => {
    queryPages.mockReturnValueOnce([{ path: "/sites/store/home/module-statuses" }]);
    expect(statusGuideUrl(site as never)).toBe("/cms/render/live/en/sites/store/home/module-statuses.html");
    expect(queryPages.mock.lastCall?.[1]).toContain("ISDESCENDANTNODE(p, '/sites/store')");
    expect(queryPages.mock.lastCall?.[1]).toContain("[j:templateName] = 'statuses'");
    queryPages.mockReturnValueOnce([]);
    expect(statusGuideUrl(site as never)).toBeNull();
  });
});
