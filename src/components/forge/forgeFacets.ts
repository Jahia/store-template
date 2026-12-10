import { getChildNodes } from "@jahia/javascript-modules-library";
import type {
  JCRNodeWrapper,
  JCRSessionWrapper,
} from "org.jahia.services.content";
import { forgeRootCategoryUuid } from "./forgeBranding";
import { FORGE_STATUS_ROOT } from "./forgeStatuses";

export interface ForgeCategoryOption {
  uuid: string;
  name: string;
}

/**
 * The site's root-category children, except the module statuses — the category facet options
 * for the storefront filter rail. Returns [] when no root category is configured or it is unreadable.
 * Sorted alphabetically by (locale-aware) display name so the facet is easy to scan;
 * `localeCompare` also satisfies the sort-with-comparator rule (S2871).
 */
export function forgeCategoryOptions(
  siteKey: string,
  session: JCRSessionWrapper,
): ForgeCategoryOption[] {
  const rootUuid = forgeRootCategoryUuid(siteKey);
  if (!rootUuid) return [];
  const options: ForgeCategoryOption[] = [];
  try {
    const root = session.getNodeByIdentifier(rootUuid);
    // The module statuses are categories too, and no store manages them.
    const isCategory = (n: JCRNodeWrapper) =>
      n.isNodeType("jnt:category") && n.getPath() !== FORGE_STATUS_ROOT;
    for (const c of getChildNodes(root, 200, 0, isCategory)) {
      options.push({ uuid: c.getIdentifier(), name: c.getDisplayableName() });
    }
  } catch {
    // root category missing / not readable — no category facet.
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}
