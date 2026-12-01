import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// forgeFacets.ts imports the Jahia SSR engine library at module load; stub it so the pure
// status helpers can be imported and tested in a plain Node environment.
const queryPages = vi.fn();
vi.mock("@jahia/javascript-modules-library", () => ({
  getChildNodes: () => [],
  getNodesByJCRQuery: (...args: unknown[]) => queryPages(...args),
  buildNodeUrl: (node: { path: string }) => `/cms/render/live/en${node.path}.html`,
  server: { osgi: { getService: () => null } },
}));

const { FORGE_STATUSES, forgeStatusLabel, forgeStatusSummary } = await import(
  "../src/components/forge/forgeFacets"
);
const { statusGuideAnchor, statusGuideUrl } = await import("../src/components/forge/statusGuide");

const LOCALES_DIR = join(__dirname, "..", "settings", "locales");

const locales = readdirSync(LOCALES_DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({
    file,
    ...(JSON.parse(readFileSync(join(LOCALES_DIR, file), "utf8")) as {
      statuses?: Record<string, string>;
      statusGuide?: {
        link?: string;
        title?: string;
        intro?: string;
        short?: Record<string, string>;
        long?: Record<string, string>;
      };
    }),
  }));

describe("forgeStatusLabel", () => {
  // A stand-in for i18next's t: the label when the key exists, else the default value.
  const labels: Record<string, string> = { "statuses.community-reviewed": "Community (reviewed)" };
  const t = (key: string, options: { defaultValue: string }) => labels[key] ?? options.defaultValue;

  it("shows the label of a status", () => {
    expect(forgeStatusLabel(t, "community-reviewed")).toBe("Community (reviewed)");
  });

  it("finds the label of a capitalized value, as migrated data stores it", () => {
    expect(forgeStatusLabel(t, "Community-Reviewed")).toBe("Community (reviewed)");
  });

  it("shows a value with no label as stored", () => {
    expect(forgeStatusLabel(t, "unknown")).toBe("unknown");
  });
});

describe("status labels", () => {
  it.each(locales)("$file: labels every status the storefront offers", ({ statuses }) => {
    for (const status of FORGE_STATUSES) {
      expect(statuses?.[status], `statuses.${status} is missing`).toBeTypeOf("string");
    }
  });

  it.each(locales)("$file: shows community-reviewed as Community (reviewed)", ({ statuses }) => {
    expect(statuses?.["community-reviewed"]).toBe("Community (reviewed)");
  });
});

describe("forgeStatusSummary", () => {
  const definitions: Record<string, string> = { "statusGuide.short.labs": "A Jahia proof of concept." };
  const t = (key: string, options: { defaultValue: string }) => definitions[key] ?? options.defaultValue;

  it("shows the short definition of a status", () => {
    expect(forgeStatusSummary(t, "labs")).toBe("A Jahia proof of concept.");
  });

  it("finds the definition of a capitalized value", () => {
    expect(forgeStatusSummary(t, "Labs")).toBe("A Jahia proof of concept.");
  });

  it("gives no definition for a status with none", () => {
    expect(forgeStatusSummary(t, "prereleased")).toBe("");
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

  it.each(locales)("$file: defines every status the storefront offers", ({ statusGuide }) => {
    for (const key of ["link", "title", "intro"] as const) {
      expect(statusGuide?.[key], `statusGuide.${key} is missing`).toBeTypeOf("string");
    }
    for (const status of FORGE_STATUSES) {
      expect(statusGuide?.short?.[status], `statusGuide.short.${status} is missing`).toBeTypeOf("string");
      expect(statusGuide?.long?.[status], `statusGuide.long.${status} is missing`).toBeTypeOf("string");
    }
  });
});
