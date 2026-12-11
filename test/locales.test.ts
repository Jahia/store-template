import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LOCALES_DIR = join(__dirname, "..", "settings", "locales");

const locales = readdirSync(LOCALES_DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({
    file,
    messages: JSON.parse(readFileSync(join(LOCALES_DIR, file), "utf8")) as {
      chrome?: { language?: { choose?: string } };
      editor?: { icon?: { svgHtmlRefused?: string; invalidType?: string } };
      screenshots?: { svgHtmlRefused?: string; invalidType?: string };
      statusGuide?: Record<string, string>;
    },
  }));

describe("locales", () => {
  it("ships at least one locale", () => {
    expect(locales.length).toBeGreaterThan(0);
  });

  // The language toggle shows only the current code ("EN"); its aria-label comes from
  // chrome.language.choose. WCAG 2.5.3 (Label in Name, axe label-content-name-mismatch)
  // requires that visible code inside the accessible name, so every translation must keep
  // the {{lang}} placeholder - dropping it silently reintroduces the violation.
  it.each(locales)("$file: chrome.language.choose interpolates the visible language code", ({ messages }) => {
    const label = messages.chrome?.language?.choose;
    expect(label, "chrome.language.choose is missing").toBeTypeOf("string");
    expect(label).toContain("{{lang}}");
  });

  // JSTORE-SEC-012: SVG and HTML are never accepted as module media. Each language must say so, name
  // the refused formats and suggest the accepted ones (WCAG 3.3.1 Error Identification, 3.3.3 Error
  // Suggestion), for the icon and the screenshot upload alike.
  it.each(locales)("$file: the media uploads explain that SVG and HTML are refused", ({ messages }) => {
    for (const label of [messages.editor?.icon?.svgHtmlRefused, messages.screenshots?.svgHtmlRefused]) {
      expect(label, "svgHtmlRefused is missing").toBeTypeOf("string");
      expect(label).toMatch(/SVG/);
      expect(label).toMatch(/HTML/);
      expect(label).toMatch(/PNG.*JPEG.*GIF.*WebP/);
    }
  });

  it.each(locales)("$file: the generic invalid-type messages list the accepted formats", ({ messages }) => {
    for (const label of [messages.editor?.icon?.invalidType, messages.screenshots?.invalidType]) {
      expect(label).toMatch(/PNG.*JPEG.*GIF.*WebP/);
    }
  });

  it.each(locales)("$file: holds the texts of the status guide page", ({ messages }) => {
    for (const key of ["link", "title", "intro"]) {
      expect(messages.statusGuide?.[key], `statusGuide.${key}`).toMatch(/\S/);
    }
  });
});
