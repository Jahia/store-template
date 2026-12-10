import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// The status helpers import the Jahia SSR engine library at module load; stub it so they can be
// tested in a plain Node environment, with fake JCR nodes.
const queryPages = vi.fn();
const addCacheDependency = vi.fn();
vi.mock("@jahia/javascript-modules-library", () => ({
  getChildNodes: (node: { children: unknown[] }) => node.children,
  getNodesByJCRQuery: (...args: unknown[]) => queryPages(...args),
  buildNodeUrl: (node: { path: string }) => `/cms/render/live/en${node.path}.html`,
  server: { osgi: { getService: () => null }, render: { addCacheDependency } },
}));

const { FORGE_STATUS_ROOT, findForgeStatus, forgeStatusLabel, forgeStatuses } = await import(
  "../src/components/forge/forgeStatuses"
);
const { statusGuideAnchor, statusGuideUrl } = await import("../src/components/forge/statusGuide");

/** A fake JCR node: its name, its string properties and, for a category, its types. */
function node(name: string, props: Record<string, string>, types: string[] = ["jnt:category"]) {
  return {
    getName: () => name,
    isNodeType: (type: string) => types.includes(type),
    hasProperty: (prop: string) => prop in props,
    getProperty: (prop: string) => ({ getString: () => props[prop] }),
  };
}

/** A fake session that holds the status category with these children, or none. */
function session(children: unknown[] | null) {
  return {
    nodeExists: (path: string) => children !== null && path === FORGE_STATUS_ROOT,
    getNode: () => ({ children }),
  };
}

const renderContext = {};

/** The statuses that a view reads from this session. */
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
  it("reads the status categories in order, with their texts", () => {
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

  it("makes the rendered fragment depend on the status categories, so an edit flushes it", () => {
    read(session([supported]));
    expect(addCacheDependency).toHaveBeenLastCalledWith(
      { flushOnPathMatchingRegexp: "/sites/systemsite/categories/module-statuses.*" },
      renderContext,
    );
  });

  it("labels a category with no title by its name", () => {
    expect(read(session([node("labs", {})]))[0].label).toBe("labs");
  });

  it("skips a child that is not a category", () => {
    const other = node("notes", {}, ["jnt:text"]);
    expect(read(session([other, supported])).map((s) => s.value)).toEqual(["supported"]);
  });

  it("gives no status when the status category is missing", () => {
    expect(read(session(null))).toEqual([]);
  });

  it("gives no status when the categories cannot be read", () => {
    const broken = {
      nodeExists: () => {
        throw new Error("no access");
      },
    };
    expect(read(broken)).toEqual([]);
  });
});

describe("forgeStatusLabel", () => {
  const statuses = read(session([supported, reviewed]));

  it("shows the label of a stored status", () => {
    expect(forgeStatusLabel(statuses, "community-reviewed")).toBe("Community (reviewed)");
  });

  it("finds a capitalized value, as migrated data stores it", () => {
    expect(findForgeStatus(statuses, "Supported")?.summary).toBe("Officially supported by Jahia.");
  });

  it("shows a value with no category as stored", () => {
    expect(forgeStatusLabel(statuses, "prereleased")).toBe("prereleased");
  });
});

describe("status guide", () => {
  const site = { getPath: () => "/sites/store", getSession: () => ({}) };

  it("links to the first page that uses the statuses template", () => {
    queryPages.mockReturnValueOnce([{ path: "/sites/store/home/module-statuses" }]);
    expect(statusGuideUrl(site as never)).toBe("/cms/render/live/en/sites/store/home/module-statuses.html");
    expect(queryPages.mock.lastCall?.[1]).toContain("[j:templateName] = 'statuses'");
  });

  it("gives no link when the site has no such page", () => {
    queryPages.mockReturnValueOnce([]);
    expect(statusGuideUrl(site as never)).toBeNull();
  });

  it("gives no link when the query fails", () => {
    queryPages.mockImplementationOnce(() => {
      throw new Error("no query support");
    });
    expect(statusGuideUrl(site as never)).toBeNull();
  });

  it("anchors each status by its lowercase value", () => {
    expect(statusGuideAnchor("Community-Reviewed")).toBe("status-community-reviewed");
  });

  const LOCALES_DIR = join(__dirname, "..", "settings", "locales");
  const locales = readdirSync(LOCALES_DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => ({
      file,
      ...(JSON.parse(readFileSync(join(LOCALES_DIR, file), "utf8")) as {
        statusGuide?: Record<string, string>;
      }),
    }));

  it.each(locales)("$file: holds the texts of the status guide page", ({ statusGuide }) => {
    for (const key of ["link", "title", "intro"]) {
      expect(statusGuide?.[key], `statusGuide.${key} is missing`).toBeTypeOf("string");
    }
  });
});
