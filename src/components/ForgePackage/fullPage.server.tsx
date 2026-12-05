import { jahiaComponent } from "@jahia/javascript-modules-library";
import { Layout } from "~/templates/Layout";
import { ForgeEntryDetail } from "~/components/forge/ForgeEntryDetail";
import { addSubtreeCacheDependency, DETAIL_CACHE_PROPERTIES } from "~/components/forge/renderCache";

/** Content template: renders a forge package as a full detail page (main resource). */
jahiaComponent(
  {
    nodeType: "jnt:forgePackage",
    name: "default",
    displayName: "Package page",
    componentType: "template",
    // Same cache policy as the ForgeModule fullPage.
    properties: DETAIL_CACHE_PROPERTIES,
  },
  (_props, { currentNode, renderContext }) => {
    addSubtreeCacheDependency(currentNode.getPath(), renderContext);
    const title = currentNode.hasProperty("jcr:title")
      ? currentNode.getProperty("jcr:title").getString()
      : currentNode.getName();
    return (
      <Layout title={title}>
        <ForgeEntryDetail node={currentNode} />
      </Layout>
    );
  },
);
