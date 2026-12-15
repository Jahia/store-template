import { describe, it, expect } from "vitest";
import { MAX_RICHTEXT_LENGTH, sanitizeHtml } from "../src/components/forge/sanitizeHtml";
import { MAX_CHANGELOG_LENGTH } from "../src/components/forge/richtextLimits";

/**
 * The SSR sanitizer is the ONLY layer covering every write path to the public detail page, so its
 * security properties must not silently regress (SECURITY-571 blind review: highest-risk gap).
 */
describe("sanitizeHtml", () => {
  it("returns an empty string for empty/nullish input", () => {
    expect(sanitizeHtml("")).toBe("");
    expect(sanitizeHtml(null)).toBe("");
    expect(sanitizeHtml(undefined)).toBe("");
  });

  it("strips <script> tags and their content", () => {
    const out = sanitizeHtml('<p>ok</p><script>alert(1)</script>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("alert(1)");
    expect(out).toContain("<p>ok</p>");
  });

  it("drops event-handler attributes", () => {
    const out = sanitizeHtml('<img src="x" onerror="alert(1)">');
    expect(out).not.toContain("onerror");
    expect(out).not.toContain("alert(1)");
  });

  it("removes javascript: URLs from href", () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain("javascript:");
  });

  it("keeps the CKEditor 5 output allowlist (figure, figcaption, table cells)", () => {
    const out = sanitizeHtml(
      '<figure class="image"><img src="/a.png" alt="a"><figcaption>cap</figcaption></figure>' +
        '<table><tr><td colspan="2">c</td></tr></table>',
    );
    expect(out).toContain("<figure");
    expect(out).toContain("<figcaption>cap</figcaption>");
    expect(out).toContain("colspan");
  });

  it("strips <video>/<audio> (deliberately removed from the allowlist — unfiltered src)", () => {
    const out = sanitizeHtml('<video src="javascript:bad"></video><audio src="x"></audio>');
    expect(out).not.toContain("<video");
    expect(out).not.toContain("<audio");
  });

  it("keeps richtext up to the maximum length as typed", () => {
    const paragraph = "<p>R&amp;D notes: Équipe d'été &amp; co</p>";
    const html = paragraph.repeat(Math.floor(MAX_RICHTEXT_LENGTH / paragraph.length));
    expect(sanitizeHtml(html)).toBe(html);
  });

  it("shortens longer richtext at a tag boundary", () => {
    const paragraph = "<p>Release notes for 2.0</p>";
    const html = paragraph.repeat(Math.ceil((MAX_RICHTEXT_LENGTH * 3) / paragraph.length));
    const out = sanitizeHtml(html);
    expect(out.length).toBeLessThanOrEqual(MAX_RICHTEXT_LENGTH);
    expect(out.startsWith(paragraph)).toBe(true);
    expect(out.endsWith(">")).toBe(true);
  });

  it("keeps a changelog up to the changelog maximum as typed", () => {
    const paragraph = "<p>Fixed the upload of a module</p>";
    const html = paragraph.repeat(Math.floor(MAX_CHANGELOG_LENGTH / paragraph.length));
    expect(sanitizeHtml(html, MAX_CHANGELOG_LENGTH)).toBe(html);
  });

  it("shortens a longer changelog at a tag boundary within the changelog maximum", () => {
    const paragraph = "<p>Fixed the upload of a module</p>";
    const html = paragraph.repeat(Math.ceil((MAX_CHANGELOG_LENGTH * 2) / paragraph.length));
    const out = sanitizeHtml(html, MAX_CHANGELOG_LENGTH);
    expect(out.length).toBeLessThanOrEqual(MAX_CHANGELOG_LENGTH);
    expect(out.length).toBeGreaterThan(MAX_CHANGELOG_LENGTH - paragraph.length);
    // The cut ends on the last ">" before the maximum, which may open the next paragraph.
    expect(out.endsWith(">")).toBe(true);
  });

  it("keeps the id of a heading or an anchor only when the store prefixed it", () => {
    const out = sanitizeHtml(
      '<h2 id="doc-faq">FAQ</h2><a id="doc-ui"></a><a href="#doc-faq">FAQ</a><h3 id="forge-module-card">x</h3><p id="doc-p">p</p>',
    );
    expect(out).toContain('<h2 id="doc-faq">FAQ</h2>');
    expect(out).toContain('<a id="doc-ui"></a>');
    expect(out).toContain('href="#doc-faq"');
    expect(out).not.toContain("forge-module-card");
    expect(out).not.toContain("doc-p");
  });
});
