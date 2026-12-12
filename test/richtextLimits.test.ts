import { describe, it, expect } from "vitest";
import { firstTooLong, MAX_CHANGELOG_LENGTH, MAX_RICHTEXT_LENGTH } from "../src/components/forge/richtextLimits";
import { VERSIONS_PAGE_SIZE } from "../src/components/forge/paging";

/** The richtext fields a module or package page renders: description, how to install, FAQ, license. */
const DETAIL_RICHTEXT_FIELDS = 4;

describe("richtext limits", () => {
  it("allows 64 KiB per field and 16 KiB per changelog", () => {
    expect(MAX_RICHTEXT_LENGTH).toBe(64 * 1024);
    expect(MAX_CHANGELOG_LENGTH).toBe(16 * 1024);
  });

  it("bounds the richtext one module page sanitizes to 576 KiB", () => {
    const perPage = DETAIL_RICHTEXT_FIELDS * MAX_RICHTEXT_LENGTH + VERSIONS_PAGE_SIZE * MAX_CHANGELOG_LENGTH;
    expect(perPage).toBeLessThanOrEqual(576 * 1024);
  });
});

describe("firstTooLong", () => {
  it("returns null when every value fits", () => {
    expect(firstTooLong([])).toBeNull();
    expect(
      firstTooLong([
        { key: "description", html: "x".repeat(10), max: 10 },
        { key: "FAQ", html: "", max: 10 },
      ]),
    ).toBeNull();
  });

  it("returns the key of the first value over its own maximum", () => {
    expect(
      firstTooLong([
        { key: "description", html: "x".repeat(10), max: 10 },
        { key: "howToInstall", html: "x".repeat(11), max: 10 },
        { key: "FAQ", html: "x".repeat(50), max: 10 },
      ]),
    ).toBe("howToInstall");
  });
});
