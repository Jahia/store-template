import { describe, expect, it, vi } from "vitest";

// The status helpers import the Jahia SSR engine library at module load: stub it.
const queryPages = vi.fn();
const addCacheDependency = vi.fn();
vi.mock("@jahia/javascript-modules-library", () => ({
  getChildNodes: (node: { children: unknown[] }, limit: number) =>
    node.children.slice(0, limit),
  getNodesByJCRQuery: (...args: unknown[]) => queryPages(...args),
  buildNodeUrl: (node: { path: string }) =>
    `/cms/render/live/en${node.path}.html`,
  server: { osgi: { getService: () => null }, render: { addCacheDependency } },
}));

const {
  FORGE_STATUS_ROOT,
  editorStatuses,
  findForgeStatus,
  forgeStatuses,
  shownForgeStatus,
} = await import("../src/components/forge/forgeStatuses");
const { statusGuideAnchor, statusGuideUrl } =
  await import("../src/components/forge/statusGuide");
const { buildEditorLabels } =
  await import("../src/components/forge/editorLabels");

function node(
  name: string,
  props: Record<string, string>,
  types: string[] = ["jnt:category"],
) {
  return {
    getName: () => name,
    isNodeType: (type: string) => types.includes(type),
    hasProperty: (prop: string) => prop in props,
    getProperty: (prop: string) => ({ getString: () => props[prop] }),
  };
}

function session(children: unknown[] | null) {
  return {
    nodeExists: (path: string) =>
      children !== null && path === FORGE_STATUS_ROOT,
    getNode: () => ({ children }),
  };
}

const renderContext = {};

function read(fakeSession: unknown) {
  return forgeStatuses(fakeSession as never, renderContext as never);
}

const supported = node("supported", {
  "jcr:title": "Supported",
  summary: "Officially supported by Jahia.",
  definition: "Built by the Jahia engineering team.",
});
const reviewed = node("community-reviewed", {
  "jcr:title": "Community (reviewed)",
});

describe("forgeStatuses", () => {
  it("reads the status categories in order, with their texts", () => {
    expect(read(session([supported, reviewed]))).toEqual([
      {
        value: "supported",
        label: "Supported",
        summary: "Officially supported by Jahia.",
        definition: "Built by the Jahia engineering team.",
      },
      {
        value: "community-reviewed",
        label: "Community (reviewed)",
        summary: "",
        definition: "",
      },
    ]);
  });

  it.each([
    ["exists", [supported]],
    ["is missing", null],
  ])(
    "makes the fragment depend on the status categories when the category %s",
    (_case, children) => {
      addCacheDependency.mockClear();
      read(session(children));
      expect(addCacheDependency).toHaveBeenCalledWith(
        {
          flushOnPathMatchingRegexp:
            "/sites/systemsite/categories/module-statuses.*",
        },
        renderContext,
      );
    },
  );

  it("reads at most 50 statuses", () => {
    const many = Array.from({ length: 60 }, (_, i) => node(`s${i}`, {}));
    expect(read(session(many))).toHaveLength(50);
  });

  it("labels a category with no title by its name", () => {
    expect(read(session([node("labs", {})]))[0].label).toBe("labs");
  });

  it("skips a child that is not a category", () => {
    const other = node("notes", {}, ["jnt:text"]);
    expect(read(session([other, supported])).map((s) => s.value)).toEqual([
      "supported",
    ]);
  });

  it("gives no status when the status category is missing", () => {
    expect(read(session(null))).toEqual([]);
  });

  it("gives no status, and logs why, when the categories cannot be read", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const failure = new Error("no access");
    const broken = {
      nodeExists: () => {
        throw failure;
      },
    };
    expect(read(broken)).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(FORGE_STATUS_ROOT),
      failure,
    );
    warn.mockRestore();
  });
});

describe("shownForgeStatus", () => {
  const statuses = read(session([supported, reviewed]));

  it("shows the category of a stored status", () => {
    expect(shownForgeStatus(statuses, "community-reviewed").label).toBe(
      "Community (reviewed)",
    );
  });

  it("finds the category of a capitalized value, as migrated data stores it", () => {
    expect(findForgeStatus(statuses, "Supported")?.summary).toBe(
      "Officially supported by Jahia.",
    );
    expect(shownForgeStatus(statuses, "Supported").value).toBe("supported");
  });

  it("shows a value with no category with its first letter in upper case, and no texts", () => {
    expect(shownForgeStatus(statuses, "prereleased")).toEqual({
      value: "prereleased",
      label: "Prereleased",
      summary: "",
      definition: "",
    });
  });

  it("shows nothing for a module with no status", () => {
    expect(shownForgeStatus(statuses, "")).toMatchObject({
      value: "",
      label: "",
    });
  });
});

describe("the module editor", () => {
  const statuses = read(session([supported, reviewed]));

  const values = (stored: string) =>
    editorStatuses(statuses, stored).map((s) => s.value);

  it("labels each status choice with the title of its category, and a stored value as the badge shows it", () => {
    expect(
      buildEditorLabels((key) => key, editorStatuses(statuses, "prereleased"))
        .metadata.statusOptions,
    ).toEqual({
      supported: "Supported",
      "community-reviewed": "Community (reviewed)",
      prereleased: "Prereleased",
    });
  });

  it("offers each status, then a stored value that no category matches", () => {
    expect(values("supported")).toEqual(["supported", "community-reviewed"]);
    expect(values("Supported")).toEqual(["supported", "community-reviewed"]);
    expect(values("prereleased")).toEqual([
      "supported",
      "community-reviewed",
      "prereleased",
    ]);
    expect(values("")).toEqual(["supported", "community-reviewed"]);
  });
});

describe("status guide", () => {
  const site = { getPath: () => "/sites/store", getSession: () => ({}) };

  it("links to a page of the site that uses the statuses template", () => {
    queryPages.mockReturnValueOnce([
      { path: "/sites/store/home/module-statuses" },
    ]);
    expect(statusGuideUrl(site as never)).toBe(
      "/cms/render/live/en/sites/store/home/module-statuses.html",
    );
    expect(queryPages.mock.lastCall?.[1]).toContain(
      "ISDESCENDANTNODE(p, '/sites/store')",
    );
    expect(queryPages.mock.lastCall?.[1]).toContain(
      "[j:templateName] = 'statuses'",
    );
  });

  it("gives no link when the site has no such page", () => {
    queryPages.mockReturnValueOnce([]);
    expect(statusGuideUrl(site as never)).toBeNull();
  });

  it("gives no link, and logs why, when the query fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const failure = new Error("no query support");
    queryPages.mockImplementationOnce(() => {
      throw failure;
    });
    expect(statusGuideUrl(site as never)).toBeNull();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("/sites/store"),
      failure,
    );
    warn.mockRestore();
  });

  it("anchors each status by its lowercase value", () => {
    expect(statusGuideAnchor("Community-Reviewed")).toBe(
      "status-community-reviewed",
    );
  });
});
