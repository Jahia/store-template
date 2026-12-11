import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ForgeEntryCard } from "../src/components/forge/ForgeEntryCard";

function card(value: string, label: string) {
  return renderToStaticMarkup(
    createElement(ForgeEntryCard, {
      title: "Analytics",
      excerpt: "",
      iconUrl: null,
      detailUrl: "/analytics.html",
      status: { value, label, summary: "", definition: "" },
    }),
  );
}

describe("ForgeEntryCard", () => {
  it("shows a medal before the label of a reviewed module", () => {
    const html = card("community-reviewed", "Community (reviewed)");
    expect(html).toMatch(/data-status="community-reviewed"><svg[^>]*aria-hidden="true".*<\/svg>Community \(reviewed\)<\/span>/);
  });

  it("shows no medal for another status", () => {
    const html = card("community", "Community");
    expect(html).toContain('data-status="community">Community</span>');
    expect(html).not.toContain("<svg");
  });
});
