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

const { definitionHtml, editorStatuses, findForgeStatus, forgeStatuses, shownForgeStatus } = await import(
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

function session(children: unknown[] | null) {
  return {
    nodeExists: (path: string) => children !== null && path === LIST,
    getNode: (path: string) => {
      if (path !== LIST) throw new Error(`unexpected read of ${path}`);
      return { children };
    },
  };
}

const renderContext = { getSite: () => ({ getPath: () => "/sites/store" }) };

function read(fakeSession: unknown) {
  return forgeStatuses(fakeSession as never, renderContext as never);
}

const supported = node("supported", {
  "jcr:title": "Supported",
  summary: "Officially supported by Jahia.",
  definition: "Built by the Jahia engineering team.",
});
const reviewed = node("community-reviewed", { "jcr:title": "Community (reviewed)" });

describe("forgeStatuses", () => {
  it("reads the statuses of the store in order, with their texts", () => {
    expect(read(session([supported, reviewed]))).toEqual([
      {
        value: "supported",
        label: "Supported",
        summary: "Officially supported by Jahia.",
        definition: "Built by the Jahia engineering team.",
      },
      { value: "community-reviewed", label: "Community (reviewed)", summary: "", definition: "" },
    ]);
  });

  it("reads the definition as stored, with no sanitizing", () => {
    const stored = "<p>Before:</p><ul><li>One</li></ul><script>alert(1)</script>";
    const [labs] = read(session([node("labs", { definition: stored })]));
    expect(labs.definition).toBe(stored);
  });

  it.each([
    ["exists", [supported]],
    ["is missing", null],
  ])("makes the fragment depend on the status list of the store when the list %s", (_case, children) => {
    addCacheDependency.mockClear();
    read(session(children));
    expect(addCacheDependency).toHaveBeenCalledWith(
      { flushOnPathMatchingRegexp: "/sites/store/contents/module-statuses.*" },
      renderContext,
    );
  });

  it("reads at most 50 statuses", () => {
    const many = Array.from({ length: 60 }, (_, i) => node(`s${i}`, {}));
    expect(read(session(many))).toHaveLength(50);
  });

  it("labels a status with no title by its name", () => {
    expect(read(session([node("labs", {})]))[0].label).toBe("labs");
  });

  it("skips a child that is not a module status", () => {
    const other = node("notes", {}, ["jnt:text"]);
    expect(read(session([other, supported])).map((s) => s.value)).toEqual(["supported"]);
  });

  it("gives no status, and logs nothing, when the store has no status list", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(read(session(null))).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("gives no status, and logs why, when the statuses cannot be read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const failure = new Error("no access");
    const broken = {
      nodeExists: () => {
        throw failure;
      },
    };
    expect(read(broken)).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(LIST), failure);
    warn.mockRestore();
  });
});

describe("definitionHtml", () => {
  it("keeps the paragraphs and the lists of a rich-text definition, and removes a script", () => {
    const html = definitionHtml("<p>Before:</p><ul><li>One</li></ul><script>alert(1)</script>");
    expect(html).toContain("<p>Before:</p>");
    expect(html).toContain("<ul><li>One</li></ul>");
    expect(html).not.toContain("<script");
  });

  it.each([
    ["no definition", ""],
    ["an empty paragraph", "<p></p>"],
    ["a paragraph of a non-breaking space", "<p>&nbsp;</p>"],
    ["blank lines", "<p> </p>\n<p>&#160;</p>"],
    ["a script alone", "<script>alert(1)</script>"],
  ])("gives no HTML for %s, so the page shows the short definition", (_case, definition) => {
    expect(definitionHtml(definition)).toBe("");
  });
});

describe("shownForgeStatus", () => {
  const statuses = read(session([supported, reviewed]));

  it("shows the status node of a stored status", () => {
    expect(shownForgeStatus(statuses, "community-reviewed").label).toBe("Community (reviewed)");
  });

  it("finds the status of a capitalized value, as migrated data stores it", () => {
    expect(findForgeStatus(statuses, "Supported")?.summary).toBe("Officially supported by Jahia.");
    expect(shownForgeStatus(statuses, "Supported").value).toBe("supported");
  });

  it("shows a value with no status node with its first letter in upper case, and no texts", () => {
    expect(shownForgeStatus(statuses, "prereleased")).toEqual({
      value: "prereleased",
      label: "Prereleased",
      summary: "",
      definition: "",
    });
  });

  it("shows nothing for a module with no status", () => {
    expect(shownForgeStatus(statuses, "")).toMatchObject({ value: "", label: "" });
  });
});

describe("the module editor", () => {
  const statuses = read(session([supported, reviewed]));

  const values = (stored: string) => editorStatuses(statuses, stored).map((s) => s.value);

  it("labels each status choice with the title of its status node, and a stored value as the badge shows it", () => {
    expect(editorStatuses(statuses, "prereleased").map((s) => s.label)).toEqual([
      "Supported",
      "Community (reviewed)",
      "Prereleased",
    ]);
  });

  it("offers each status, then a stored value that no status node matches", () => {
    expect(values("supported")).toEqual(["supported", "community-reviewed"]);
    expect(values("Supported")).toEqual(["supported", "community-reviewed"]);
    expect(values("prereleased")).toEqual(["supported", "community-reviewed", "prereleased"]);
    expect(values("")).toEqual(["supported", "community-reviewed"]);
  });
});

describe("status guide", () => {
  const site = { getPath: () => "/sites/store", getSession: () => ({}) };

  it("links to a page of the site that uses the statuses template", () => {
    queryPages.mockReturnValueOnce([{ path: "/sites/store/home/module-statuses" }]);
    expect(statusGuideUrl(site as never)).toBe("/cms/render/live/en/sites/store/home/module-statuses.html");
    expect(queryPages.mock.lastCall?.[1]).toContain("ISDESCENDANTNODE(p, '/sites/store')");
    expect(queryPages.mock.lastCall?.[1]).toContain("[j:templateName] = 'statuses'");
  });

  it("gives no link, and logs nothing, when the site has no such page", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    queryPages.mockReturnValueOnce([]);
    expect(statusGuideUrl(site as never)).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("gives no link, and logs why, when the query fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const failure = new Error("no query support");
    queryPages.mockImplementationOnce(() => {
      throw failure;
    });
    expect(statusGuideUrl(site as never)).toBeNull();
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/sites/store"), failure);
    warn.mockRestore();
  });
});
