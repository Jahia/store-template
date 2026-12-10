import { getChildNodes } from "@jahia/javascript-modules-library";
import type { JCRNodeWrapper, JCRSessionWrapper } from "org.jahia.services.content";
import { forgeRootCategoryUuid } from "./forgeBranding";
import { FORGE_STATUS_ROOT } from "./forgeStatuses";

export interface ForgeCategoryOption {
  uuid: string;
  name: string;
}

/** The category choices of the facet rail and the module editor; `localeCompare` satisfies Sonar S2871. */
export function forgeCategoryOptions(
  siteKey: string,
  session: JCRSessionWrapper,
): ForgeCategoryOption[] {
  const rootUuid = forgeRootCategoryUuid(siteKey);
  if (!rootUuid) return [];
  const options: ForgeCategoryOption[] = [];
  try {
    const root = session.getNodeByIdentifier(rootUuid);
    // jahia-store keeps the module statuses out of a store's categories.
    const isCategory = (n: JCRNodeWrapper) => n.isNodeType("jnt:category") && n.getPath() !== FORGE_STATUS_ROOT;
    for (const c of getChildNodes(root, 200, 0, isCategory)) {
      options.push({ uuid: c.getIdentifier(), name: c.getDisplayableName() });
    }
  } catch (error) {
    console.warn(`Cannot read the root category ${rootUuid} of site ${siteKey}`, error);
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}
