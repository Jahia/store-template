import { getChildNodes, server } from "@jahia/javascript-modules-library";
import type { JCRNodeWrapper, JCRSessionWrapper } from "org.jahia.services.content";
import type { RenderContext } from "org.jahia.services.render";
import { str } from "./nodeProps";

/** The list of the module statuses of a store, relative to its site; jahia-store defines its types. */
export const FORGE_STATUS_LIST = "contents/module-statuses";

/** The statuses that a store shows, at most. */
const MAX_STATUSES = 50;

/** A module status: the name that a module stores, its title, and its short and long definitions as stored. */
export interface ForgeStatus {
  value: string;
  label: string;
  summary: string;
  definition: string;
}

/** The status nodes of a status list, in order. */
export function forgeStatusNodes(list: JCRNodeWrapper): JCRNodeWrapper[] {
  return getChildNodes(list, MAX_STATUSES).filter((n) => n.isNodeType("jnt:forgeModuleStatus"));
}

/** A status node, with its name as the value and as the label when it has no title. */
export function forgeStatus(node: JCRNodeWrapper): ForgeStatus {
  return {
    value: node.getName(),
    label: str(node, "jcr:title") || node.getName(),
    summary: str(node, "summary"),
    definition: str(node, "definition"),
  };
}

/** The module statuses of the store of the request, in order; empty when the list is missing or unreadable. */
export function forgeStatuses(session: JCRSessionWrapper, renderContext: RenderContext): ForgeStatus[] {
  const listPath = `${renderContext.getSite().getPath()}/${FORGE_STATUS_LIST}`;
  server.render.addCacheDependency({ flushOnPathMatchingRegexp: `${listPath}.*` }, renderContext);
  try {
    if (!session.nodeExists(listPath)) return [];
    return forgeStatusNodes(session.getNode(listPath)).map(forgeStatus);
  } catch (error) {
    console.warn(`Cannot read the module statuses under ${listPath}`, error);
    return [];
  }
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
