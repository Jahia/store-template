import { buildNodeUrl, jahiaComponent } from "@jahia/javascript-modules-library";
import { ForgeEntryCard } from "~/components/forge/ForgeEntryCard";
import { excerpt, forgeAuthor, forgeCategoryNames, forgeIconUrl } from "~/components/forge/forgeCard";
import { forgeStatusLabel, forgeStatuses } from "~/components/forge/forgeStatuses";

interface ForgeEntryProps {
  "jcr:title"?: string;
  description?: string;
  status?: string;
}

/** Card view of a forge package in a list (same presentation as a module). */
jahiaComponent(
  {
    nodeType: "jnt:forgePackage",
    name: "default",
    displayName: "Package card",
    componentType: "view",
    properties: { "cache.mainResource": "true" },
  },
  ({ "jcr:title": title, description, status }: ForgeEntryProps, { currentNode, renderContext }) => {
    return (
      <ForgeEntryCard
        title={title || currentNode.getName()}
        excerpt={excerpt(description || "")}
        iconUrl={forgeIconUrl(currentNode)}
        detailUrl={buildNodeUrl(currentNode)}
        status={status}
        statusLabel={status ? forgeStatusLabel(forgeStatuses(currentNode.getSession(), renderContext), status) : undefined}
        author={forgeAuthor(currentNode)}
        categories={forgeCategoryNames(currentNode)}
      />
    );
  },
);
