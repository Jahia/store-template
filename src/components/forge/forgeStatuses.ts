import { getChildNodes, server } from "@jahia/javascript-modules-library";
import type { JCRSessionWrapper } from "org.jahia.services.content";
import type { RenderContext } from "org.jahia.services.render";
import { str } from "./nodeProps";
import { sanitizeHtml } from "./sanitizeHtml";

/** The list of the module statuses of a store, relative to its site; jahia-store defines its types. */
export const FORGE_STATUS_LIST = "contents/module-statuses";

/**
 * A module status: the name of the status node that a module stores and its texts in the session language, or a
 * stored value that no status matches, labeled by that value with a capital first letter and with no texts.
 */
export interface ForgeStatus {
  value: string;
  label: string;
  /** Shown on hover and keyboard focus of the status badge. */
  summary: string;
  /** Shown on the status guide page: rich text as stored, which `definitionHtml` sanitizes. */
  definition: string;
}

/**
 * The module statuses of the store of the request, in their order. Empty when the store has no status list or it is
 * unreadable.
 */
export function forgeStatuses(session: JCRSessionWrapper, renderContext: RenderContext): ForgeStatus[] {
  const listPath = `${renderContext.getSite().getPath()}/${FORGE_STATUS_LIST}`;
  server.render.addCacheDependency({ flushOnPathMatchingRegexp: `${listPath}.*` }, renderContext);
  try {
    if (!session.nodeExists(listPath)) return [];
    return getChildNodes(session.getNode(listPath), 50)
      .filter((n) => n.isNodeType("jnt:forgeModuleStatus"))
      .map((n) => ({
        value: n.getName(),
        label: str(n, "jcr:title") || n.getName(),
        summary: str(n, "summary"),
        definition: str(n, "definition"),
      }));
  } catch (error) {
    console.warn(`Cannot read the module statuses under ${listPath}`, error);
    return [];
  }
}


/**
 * The sanitized HTML of a rich-text definition, or "" when it shows no text, such as the `<p>&nbsp;</p>` that an
 * editor leaves in a cleared field.
 */
export function definitionHtml(definition: string): string {
  const html = sanitizeHtml(definition);
  const text = html.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;|\u00a0/g, " ");
  return text.trim() ? html : "";
}

/** Migrated 4.3.0 data can store a capitalized value ("Supported"), so the match ignores the case. */
export function findForgeStatus(statuses: readonly ForgeStatus[], value: string): ForgeStatus | undefined {
  const key = value.toLowerCase();
  return statuses.find((s) => s.value.toLowerCase() === key);
}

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

export function editorStatuses(statuses: readonly ForgeStatus[], stored: string): readonly ForgeStatus[] {
  if (!stored || findForgeStatus(statuses, stored)) return statuses;
  return [...statuses, shownForgeStatus(statuses, stored)];
}
