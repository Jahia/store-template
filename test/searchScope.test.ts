import { describe, expect, it } from "vitest";
import { SEARCH_SITE_PARAM, searchQueryParts } from "~/components/forge/searchScope";

describe("searchQueryParts", () => {
  it("sends the site scope with the keyword", () => {
    expect(searchQueryParts("luxe", "store")).toEqual(["src_terms=luxe", "src_sites=store"]);
  });

  it("encodes both values", () => {
    expect(searchQueryParts("a&b c", "my site")).toEqual(["src_terms=a%26b%20c", "src_sites=my%20site"]);
  });

  it("sends nothing without a keyword", () => {
    expect(searchQueryParts("", "store")).toEqual([]);
  });

  it("uses the parameter Jahia reads as the search's site", () => {
    expect(SEARCH_SITE_PARAM).toBe("src_sites");
  });
});
