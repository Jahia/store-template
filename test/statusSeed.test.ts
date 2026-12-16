import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The import of the template set seeds the module statuses of a new store (settings/import.xml).
const seed = readFileSync(join(__dirname, "..", "settings", "import.xml"), "utf8");
const list = seed.slice(seed.indexOf('<module-statuses jcr:primaryType="jnt:forgeModuleStatusList">'));
const names = [...list.matchAll(/<([a-z-]+) jcr:primaryType="jnt:forgeModuleStatus"/g)].map((m) => m[1]);

/** The English short definition of a status, unescaped from its XML attribute. */
function englishSummary(name: string): string {
  const node = list.slice(list.indexOf(`<${name} `), list.indexOf(`</${name}>`));
  const english = node.slice(node.indexOf("<j:translation_en"), node.indexOf("<j:translation_fr"));
  const value = /summary="([^"]*)"/.exec(english)?.[1] ?? "";
  return value.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
}

describe("the seeded short definitions", () => {
  it("seed the five statuses, in the order of the Status filter of a new store", () => {
    expect(names).toEqual(["supported", "community-reviewed", "community", "labs", "legacy"]);
  });

  // An anchor, not a Jahia internal link: a site created on the template set keeps the reference of an internal
  // link to the page of the template set, under /modules.
  it.each(names)("link %s to its own section of the Module statuses page, by its anchor", (name) => {
    const links = [...englishSummary(name).matchAll(/<a href="([^"]*)">/g)].map((m) => m[1]);
    expect(links).toEqual([`#status-${name}`]);
  });
});
