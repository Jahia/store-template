import { describe, it, expect, vi, afterEach } from "vitest";

const getNodesByJCRQuery = vi.fn(() => []);
vi.mock("@jahia/javascript-modules-library", () => ({
  buildNodeUrl: () => "/file-url",
  getChildNodes: () => [],
  getNodesByJCRQuery,
}));

const { latestReleaseDates, RELEASE_DATES_TTL_MS } = await import("../src/components/forge/versions");

const session = (workspace: string) => ({ getWorkspace: () => ({ getName: () => workspace }) }) as never;

describe("latestReleaseDates", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reuses the catalogue scan for the same catalogue within the reuse period", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    getNodesByJCRQuery.mockClear();

    latestReleaseDates(session("live"), "/sites/store/contents/modules-repository");
    const scansForFirstCall = getNodesByJCRQuery.mock.calls.length;
    expect(scansForFirstCall).toBe(2);

    now.mockReturnValue(1_000_000 + RELEASE_DATES_TTL_MS - 1);
    latestReleaseDates(session("live"), "/sites/store/contents/modules-repository");
    expect(getNodesByJCRQuery.mock.calls.length).toBe(scansForFirstCall);
  });

  it("scans again for another catalogue, another workspace, or after the reuse period", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(5_000_000);
    getNodesByJCRQuery.mockClear();

    latestReleaseDates(session("live"), "/sites/store/contents/other-repository");
    latestReleaseDates(session("default"), "/sites/store/contents/other-repository");
    expect(getNodesByJCRQuery.mock.calls.length).toBe(4);

    now.mockReturnValue(5_000_000 + RELEASE_DATES_TTL_MS);
    latestReleaseDates(session("live"), "/sites/store/contents/other-repository");
    expect(getNodesByJCRQuery.mock.calls.length).toBe(6);
  });
});
