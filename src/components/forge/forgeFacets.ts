import { getChildNodes } from "@jahia/javascript-modules-library";
import type { JCRSessionWrapper } from "org.jahia.services.content";
import { forgeRootCategoryUuid } from "./forgeBranding";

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
    for (const c of getChildNodes(root, 200, 0, (n) => n.isNodeType("jnt:category"))) {
      options.push({ uuid: c.getIdentifier(), name: c.getDisplayableName() });
    }
  } catch (error) {
    console.warn(`Cannot read the root category ${rootUuid} of site ${siteKey}`, error);
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}
