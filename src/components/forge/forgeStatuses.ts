import { getChildNodes, server } from "@jahia/javascript-modules-library";
import type { JCRSessionWrapper } from "org.jahia.services.content";
import type { RenderContext } from "org.jahia.services.render";
import { str } from "./nodeProps";

/**
 * The category whose subcategories are the module statuses. jahia-store creates it, with the
 * jmix:forgeStatusInfo texts, and offers the same subcategories in jContent
 * (ForgeStatusChoiceListInitializer).
 */
export const FORGE_STATUS_ROOT = "/sites/systemsite/categories/module-statuses";

/** A module status: the subcategory name that a module stores, and its texts in the session language. */
export interface ForgeStatus {
  value: string;
  label: string;
  /** One-sentence definition, shown on hover of the status badge. */
  summary: string;
  /** Full definition, shown on the status guide page. */
  definition: string;
}

/**
 * The module statuses, in the order of their subcategories. Empty when the status category is
 * missing or unreadable, as on a Jahia that runs a jahia-store older than 5.3.0. The fragment
 * being rendered depends on the status categories, so an edit of a status flushes it.
 */
export function forgeStatuses(session: JCRSessionWrapper, renderContext: RenderContext): ForgeStatus[] {
  server.render.addCacheDependency({ flushOnPathMatchingRegexp: `${FORGE_STATUS_ROOT}.*` }, renderContext);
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
  } catch {
    return [];
  }
}

/**
 * The status that a module stores. Migrated 4.3.0 data can store a capitalized value
 * ("Supported"), so the match is case-insensitive.
 */
export function findForgeStatus(statuses: readonly ForgeStatus[], value: string): ForgeStatus | undefined {
  const key = value.toLowerCase();
  return statuses.find((s) => s.value.toLowerCase() === key);
}

/** The label of a stored status, or the stored value when no status category matches it. */
export function forgeStatusLabel(statuses: readonly ForgeStatus[], value: string): string {
  return findForgeStatus(statuses, value)?.label ?? value;
}
