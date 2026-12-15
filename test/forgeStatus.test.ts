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

const { editorStatuses, forgeStatuses, shownForgeStatus } = await import(
  "../src/components/forge/forgeStatuses"
);
const { shortDefinitionHtml, statusGuideUrl } = await import("../src/components/forge/statusGuide");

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
    getNode: (path: string) => (path === LIST ? { children } : undefined),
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

describe("shortDefinitionHtml", () => {
  const status = (summary: string) => ({ value: "supported", label: "Supported", summary, definition: "" });
  const GUIDE = "/cms/render/live/en/sites/store/home/module-statuses.html";

  it("keeps the rich text of a short definition, with its links", () => {
    const summary = '<p>Supported by <strong>Jahia</strong>. <a href="https://academy.jahia.com/support">Support</a></p>';
    expect(shortDefinitionHtml(status(summary), GUIDE)).toBe(summary);
  });

  it("links an anchor of a status to its section on the guide page", () => {
    const summary = '<p>Supported by Jahia. <a href="#status-supported" title="Supported">Full definition of Supported</a></p>';
    expect(shortDefinitionHtml(status(summary), GUIDE)).toBe(
      `<p>Supported by Jahia. <a href="${GUIDE}#status-supported" title="Supported">Full definition of Supported</a></p>`,
    );
  });

  it("keeps the text of an anchor of a status, with no link, when the store has no guide page", () => {
    const summary = '<p>Supported by Jahia. <a href="#status-supported">Full definition of Supported</a></p>';
    expect(shortDefinitionHtml(status(summary), null)).toBe("<p>Supported by Jahia. Full definition of Supported</p>");
  });

  it("sanitizes a short definition that holds a script", () => {
    expect(shortDefinitionHtml(status('<p onclick="x()">Supported<script>alert(1)</script></p>'), GUIDE)).toBe(
      "<p>Supported</p>",
    );
  });

  it("drops the part of a guide URL that would leave the href", () => {
    const html = shortDefinitionHtml(status('<a href="#status-supported">Supported</a>'), '/home/a" onclick="x()');
    expect(html).not.toContain("onclick");
  });

  it.each(["", "<p></p>", "<p>&nbsp;</p>"])("gives no tooltip for a short definition with no text: %j", (summary) => {
    expect(shortDefinitionHtml(status(summary), GUIDE)).toBe("");
  });
});

describe("statusGuideUrl", () => {
  // A node of the repository, with its parent; getParent throws at the root.
  interface Stored {
    path: string;
    isNodeType: (type: string) => boolean;
    getParent: () => Stored;
  }
  function stored(path: string, type: string, parent?: Stored): Stored {
    return {
      path,
      isNodeType: (t: string) => t === type,
      getParent: () => {
        if (!parent) throw new Error("root");
        return parent;
      },
    };
  }
  const root = stored("/", "rep:root");
  const home = stored("/sites/store/home", "jnt:page", root);
  const page = stored("/sites/store/home/module-statuses", "jnt:page", home);
  const area = stored("/sites/store/home/module-statuses/main", "jnt:contentList", page);
  const onPage = stored("/sites/store/home/module-statuses/main/statuses", "jnt:contentReference", area);
  const inFolder = stored("/sites/store/contents/statuses", "jnt:contentReference", stored("/sites/store/contents", "jnt:contentFolder", root));

  function site(hasList: boolean) {
    const session = {
      nodeExists: (path: string) => hasList && path === LIST,
      getNode: () => ({ getIdentifier: () => "list-id" }),
    };
    return { getPath: () => "/sites/store", getSession: () => session } as never;
  }

  it("links to the page that holds a reference to the status list of the site", () => {
    queryPages.mockReturnValueOnce([inFolder, onPage]);
    expect(statusGuideUrl(site(true))).toBe("/cms/render/live/en/sites/store/home/module-statuses.html");
    expect(queryPages.mock.lastCall?.[1]).toContain("FROM [jnt:contentReference]");
    expect(queryPages.mock.lastCall?.[1]).toContain("ISDESCENDANTNODE(r, '/sites/store')");
    expect(queryPages.mock.lastCall?.[1]).toContain("[j:node] = 'list-id'");
  });

  it("links to no page when no page holds a reference to the list, or when the site has no list", () => {
    queryPages.mockReturnValueOnce([inFolder]);
    expect(statusGuideUrl(site(true))).toBeNull();
    queryPages.mockReturnValueOnce([]);
    expect(statusGuideUrl(site(true))).toBeNull();
    queryPages.mockClear();
    expect(statusGuideUrl(site(false))).toBeNull();
    expect(queryPages).not.toHaveBeenCalled();
  });
});
