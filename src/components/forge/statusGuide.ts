import { buildNodeUrl, getNodesByJCRQuery } from "@jahia/javascript-modules-library";
import type { JCRNodeWrapper } from "org.jahia.services.content";
import type { JCRSiteNode } from "org.jahia.services.content.decorator";
import { FORGE_STATUS_LIST } from "./forgeStatuses";
import { sql } from "./nodeProps";

/** The references to the status list that the guide reads, at most, before it finds one on a page. */
const MAX_REFERENCES = 10;

/** The id of the section of the status guide that defines one status. */
export function statusGuideAnchor(status: string): string {
  return `status-${status}`;
}

/** The page that holds a node, or null when no page does, as for a node of a contents folder. */
function pageOf(node: JCRNodeWrapper): JCRNodeWrapper | null {
  let current: JCRNodeWrapper | null = node;
  while (current && !current.isNodeType("jnt:page")) {
    try {
      current = current.getParent() as unknown as JCRNodeWrapper;
    } catch {
      // getParent throws at the root.
      current = null;
    }
  }
  return current;
}

/**
 * The URL of a page of the site that shows the status list of the store through a Content reference, or null
 * when no page does, as on a store created before 5.2.0. The query reads the workspace of the request, so the
 * live store links to the page once the page and its reference are published.
 */
export function statusGuideUrl(site: JCRSiteNode): string | null {
  const session = site.getSession();
  const listPath = `${site.getPath()}/${FORGE_STATUS_LIST}`;
  try {
    if (!session.nodeExists(listPath)) return null;
    const references = getNodesByJCRQuery(
      session,
      `SELECT * FROM [jnt:contentReference] AS r WHERE ISDESCENDANTNODE(r, '${sql(site.getPath())}') AND r.[j:node] = '${sql(session.getNode(listPath).getIdentifier())}'`,
      MAX_REFERENCES,
    );
    for (const reference of references) {
      const page = pageOf(reference);
      if (page) return buildNodeUrl(page);
    }
    return null;
  } catch (error) {
    console.warn(`Cannot find the status guide page of ${site.getPath()}`, error);
    return null;
  }
}
