import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The page registers its render function through jahiaComponent: keep it to render the page alone.
const page = vi.hoisted(() => ({ render: null as null | ((props: object, context: object) => ReactNode) }));
vi.mock("@jahia/javascript-modules-library", () => ({
  jahiaComponent: (_options: object, render: (props: object, context: object) => ReactNode) => {
    page.render = render;
  },
  Area: () => null,
  getChildNodes: (node: { children: unknown[] }, limit: number) => node.children.slice(0, limit),
  server: { render: { addCacheDependency: () => undefined } },
}));
vi.mock("~/templates/Layout", () => ({ Layout: ({ children }: { children: ReactNode }) => children }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

await import("../src/templates/Page/statuses.server");

const LIST = "/sites/store/contents/module-statuses";

function status(name: string, props: Record<string, string>) {
  return {
    getName: () => name,
    isNodeType: (type: string) => type === "jnt:forgeModuleStatus",
    hasProperty: (prop: string) => prop in props,
    getProperty: (prop: string) => ({ getString: () => props[prop] }),
  };
}

function render(children: unknown[]) {
  const session = { nodeExists: (path: string) => path === LIST, getNode: () => ({ children }) };
  const context = {
    currentNode: { getSession: () => session },
    renderContext: { getSite: () => ({ getPath: () => "/sites/store" }) },
  };
  return renderToStaticMarkup(createElement(() => page.render?.({}, context)));
}

const itemOf = (html: string, value: string) =>
  new RegExp(`<div[^>]*data-status-definition="${value}"[^>]*><dt[^>]*>([\\s\\S]*?)</dt><dd[^>]*>([\\s\\S]*?)</dd></div>`).exec(html);
const definitionOf = (html: string, value: string) => itemOf(html, value)?.[2];

describe("the status guide page", () => {
  it("names each status by its title in the store", () => {
    const html = render([status("labs", { "jcr:title": "Labs (beta)", summary: "A proof of concept." })]);
    expect(itemOf(html, "labs")?.[1]).toBe("Labs (beta)");
  });

  it("renders a rich-text definition with its lists, and without its script", () => {
    const html = render([
      status("labs", { definition: "<p>Before:</p><ul><li>One</li></ul><script>alert(1)</script>" }),
    ]);
    expect(definitionOf(html, "labs")).toBe("<p>Before:</p><ul><li>One</li></ul>");
    expect(html).not.toContain("<script");
  });

  it("shows the short definition when the definition holds no text", () => {
    const html = render([status("labs", { summary: "A proof of concept.", definition: "<p>&nbsp;</p>" })]);
    expect(definitionOf(html, "labs")).toBe("A proof of concept.");
  });

  it("shows a notice when a status has no definition and no short definition", () => {
    expect(definitionOf(render([status("labs", {})]), "labs")).toBe("statusGuide.noDefinition");
  });
});
