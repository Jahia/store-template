import { describe, it, expect, vi, afterEach } from "vitest";

let newestVersion = { id: "v-1", lastModified: "2026-12-01T10:00:00.000Z" };
const newestNode = () => ({
  getIdentifier: () => newestVersion.id,
  hasProperty: (name: string) => name === "jcr:lastModified",
  getProperty: () => ({ getString: () => newestVersion.lastModified, isMultiple: () => false }),
});
const getNodesByJCRQuery = vi.fn((_session: unknown, query: string) =>
  query.includes("ORDER BY") ? [newestNode()] : [],
);
vi.mock("@jahia/javascript-modules-library", () => ({
  buildNodeUrl: () => "/file-url",
  getChildNodes: () => [],
  getNodesByJCRQuery,
}));

const { latestReleaseDates, RELEASE_DATES_TTL_MS } = await import("../src/components/forge/versions");

const session = (workspace: string) => ({ getWorkspace: () => ({ getName: () => workspace }) }) as never;
const fullScans = () => getNodesByJCRQuery.mock.calls.filter(([, q]) => !String(q).includes("ORDER BY")).length;

describe("latestReleaseDates", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reuses the catalogue scan while no published version changed", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    getNodesByJCRQuery.mockClear();

    latestReleaseDates(session("live"), "/sites/store/contents/modules-repository");
    expect(fullScans()).toBe(2);

    latestReleaseDates(session("live"), "/sites/store/contents/modules-repository");
    expect(fullScans()).toBe(2);
  });

  it("scans again at once when a version is published between two renders", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(2_000_000);
    getNodesByJCRQuery.mockClear();

    latestReleaseDates(session("live"), "/sites/store/contents/new-release-repository");
    expect(fullScans()).toBe(2);

    newestVersion = { id: "v-2", lastModified: "2026-12-05T16:00:00.000Z" };
    now.mockReturnValue(2_000_001);
    latestReleaseDates(session("live"), "/sites/store/contents/new-release-repository");
    expect(fullScans()).toBe(4);
  });

  it("scans again for another catalogue, another workspace, or after the reuse period", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(5_000_000);
    getNodesByJCRQuery.mockClear();

    latestReleaseDates(session("live"), "/sites/store/contents/other-repository");
    latestReleaseDates(session("default"), "/sites/store/contents/other-repository");
    expect(fullScans()).toBe(4);

    now.mockReturnValue(5_000_000 + RELEASE_DATES_TTL_MS);
    latestReleaseDates(session("live"), "/sites/store/contents/other-repository");
    expect(fullScans()).toBe(6);
  });
});
