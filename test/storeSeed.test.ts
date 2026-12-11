import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REVIEWED_STATUS } from "../src/components/forge/ReviewedMedal";

// A new store gets its module statuses from the import of this template set.
const root = join(__dirname, "..");
const importXml = readFileSync(join(root, "settings", "import.xml"), "utf8");
const list = /<module-statuses jcr:primaryType="jnt:forgeModuleStatusList">([\s\S]*?)<\/module-statuses>/.exec(importXml);
const statuses = [...(list?.[1] ?? "").matchAll(/<([a-z-]+) jcr:primaryType="jnt:forgeModuleStatus">([\s\S]*?)<\/\1>/g)];

describe("the module statuses of a new store", () => {
  it("are the five statuses, in order, with the reviewed status that the medal reads", () => {
    expect(statuses.map(([, name]) => name)).toEqual(["community", REVIEWED_STATUS, "labs", "supported", "legacy"]);
  });

  it.each(["en", "fr"])("each have a title, a short definition and a definition in %s", (language) => {
    const translation = new RegExp(`<j:translation_${language}[^>]*?jcr:title="[^"]+"[^>]*?summary="[^"]+"[^>]*?definition="[^"]+"`);
    for (const [, name, body] of statuses) {
      expect(body, name).toMatch(translation);
    }
  });

  it("require the jahia-store version that defines their node types", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { jahia: { "module-dependencies": string } };
    // A range holds a comma too, so the entry is matched in the whole list.
    expect(pkg.jahia["module-dependencies"]).toMatch(/(^|,)jahia-store=\[5\.3,6\)(,|$)/);
  });
});
