import { getChildNodes, server } from "@jahia/javascript-modules-library";
import type { JCRSessionWrapper } from "org.jahia.services.content";
import type { RenderContext } from "org.jahia.services.render";
import { str } from "./nodeProps";

/** The category whose subcategories are the module statuses; jahia-store creates it. */
export const FORGE_STATUS_ROOT = "/sites/systemsite/categories/module-statuses";

/**
 * A module status: the subcategory name that a module stores and its texts in the session language, or a stored
 * value that no subcategory matches, labeled by that value with no texts.
 */
export interface ForgeStatus {
  value: string;
  label: string;
  /** Shown on hover and keyboard focus of the status badge. */
  summary: string;
  /** Shown on the status guide page. */
  definition: string;
}

/**
 * The module statuses, in the order of their subcategories. Empty when the status category is missing or
 * unreadable, as on a Jahia that runs a jahia-store older than 5.3.0.
 */
export function forgeStatuses(
  session: JCRSessionWrapper,
  renderContext: RenderContext,
): ForgeStatus[] {
  server.render.addCacheDependency(
    { flushOnPathMatchingRegexp: `${FORGE_STATUS_ROOT}.*` },
    renderContext,
  );
  try {
    if (!session.nodeExists(FORGE_STATUS_ROOT)) return [];
    return getChildNodes(session.getNode(FORGE_STATUS_ROOT), 50)
      .filter((n) => n.isNodeType("jnt:category"))
      .map((n) => ({
        value: n.getName(),
        label: str(n, "jcr:title") || n.getName(),
        summary: str(n, "summary"),
        definition: str(n, "definition"),
      }));
  } catch (error) {
    console.warn(
      `Cannot read the module statuses under ${FORGE_STATUS_ROOT}`,
      error,
    );
    return [];
  }
}

/** Migrated 4.3.0 data can store a capitalized value ("Supported"), so the match ignores the case. */
export function findForgeStatus(
  statuses: readonly ForgeStatus[],
  value: string,
): ForgeStatus | undefined {
  const key = value.toLowerCase();
  return statuses.find((s) => s.value.toLowerCase() === key);
}

export function shownForgeStatus(
  statuses: readonly ForgeStatus[],
  value: string,
): ForgeStatus {
  return (
    findForgeStatus(statuses, value) ?? {
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
      summary: "",
      definition: "",
    }
  );
}

/** The statuses that the editor offers: each category, then a stored value that none matches, as the badge shows it. */
export function editorStatuses(
  statuses: readonly ForgeStatus[],
  stored: string,
): readonly ForgeStatus[] {
  return !stored || findForgeStatus(statuses, stored)
    ? statuses
    : [...statuses, shownForgeStatus(statuses, stored)];
}
