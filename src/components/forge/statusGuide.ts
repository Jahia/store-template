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
 * The URL of a page of the site that uses the `statuses` template, or null when the site has none,
 * as on a store created before the template existed.
 */
export function statusGuideUrl(site: JCRSiteNode): string | null {
  try {
    const pages = getNodesByJCRQuery(
      site.getSession(),
      `SELECT * FROM [jnt:page] AS p WHERE ISDESCENDANTNODE(p, '${sql(site.getPath())}') AND p.[j:templateName] = '${STATUS_GUIDE_TEMPLATE}'`,
      1,
    );
    return pages.length > 0 ? buildNodeUrl(pages[0]) : null;
  } catch (error) {
    console.warn(`Cannot find the status guide page of ${site.getPath()}`, error);
    return null;
  }
}
