import { buildNodeUrl, getNodesByJCRQuery } from "@jahia/javascript-modules-library";
import type { JCRSiteNode } from "org.jahia.services.content.decorator";
import { sql } from "./nodeProps";

/** The name of the page template that explains the module statuses (templates/Page/statuses). */
export const STATUS_GUIDE_TEMPLATE = "statuses";

/** The id of the section of the status guide that defines one status. */
export function statusGuideAnchor(status: string): string {
  return `status-${status.toLowerCase()}`;
}

/**
 * The URL of the page that explains the module statuses: the first page of the site that uses
 * the `statuses` template. Null when the site has no such page, as on a store created before the
 * template existed, so a caller shows no link.
 */
export function statusGuideUrl(site: JCRSiteNode): string | null {
  try {
    const pages = getNodesByJCRQuery(
      site.getSession(),
      `SELECT * FROM [jnt:page] AS p WHERE ISDESCENDANTNODE(p, '${sql(site.getPath())}') AND p.[j:templateName] = '${STATUS_GUIDE_TEMPLATE}'`,
      1,
    );
    return pages.length > 0 ? buildNodeUrl(pages[0]) : null;
  } catch {
    // No query support, or the page is not readable for this visitor: no link.
    return null;
  }
}
