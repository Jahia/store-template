import { getChildNodes, server } from "@jahia/javascript-modules-library";
import type { JCRSessionWrapper } from "org.jahia.services.content";
import type { RenderContext } from "org.jahia.services.render";
import { str } from "./nodeProps";

/** The category whose subcategories are the module statuses; jahia-store creates it. */
export const FORGE_STATUS_ROOT = "/sites/systemsite/categories/module-statuses";

/** A module status: the subcategory name that a module stores, and its texts in the session language. */
export interface ForgeStatus {
  value: string;
  label: string;
  /** Shown on hover of the status badge. */
  summary: string;
  /** Shown on the status guide page. */
  definition: string;
}

/**
 * The module statuses, in the order of their subcategories. Empty when the status category is
 * missing or unreadable, as on a Jahia that runs a jahia-store older than 5.3.0. An edit of a
 * status flushes the fragment being rendered.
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
  } catch (error) {
    console.warn(`Cannot read the module statuses under ${FORGE_STATUS_ROOT}`, error);
    return [];
  }
}

/** Migrated 4.3.0 data can store a capitalized value ("Supported"), so the match ignores the case. */
export function findForgeStatus(statuses: readonly ForgeStatus[], value: string): ForgeStatus | undefined {
  const key = value.toLowerCase();
  return statuses.find((s) => s.value.toLowerCase() === key);
}

/**
 * The status to show for a stored value: its category, or, when no category matches, the stored
 * value with its first letter in upper case and no texts.
 */
export function shownForgeStatus(statuses: readonly ForgeStatus[], value: string): ForgeStatus {
  return (
    findForgeStatus(statuses, value) ?? {
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
      summary: "",
      definition: "",
    }
  );
}

/** The values that the status field of the editor offers: each category, then a stored value that none matches. */
export function editorStatusOptions(statuses: readonly ForgeStatus[], value: string): string[] {
  const values = statuses.map((s) => s.value);
  return value && !values.includes(value) ? [...values, value] : values;
}
