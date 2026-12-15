import type { JCRNodeWrapper } from "org.jahia.services.content";

/** Read a string property (locale-aware via the render session), or "". */
export function str(node: JCRNodeWrapper, name: string): string {
  return node.hasProperty(name) ? node.getProperty(name).getString() : "";
}

/** Read a boolean property, or false. */
export function bool(node: JCRNodeWrapper, name: string): boolean {
  return node.hasProperty(name) && node.getProperty(name).getBoolean();
}

/**
 * Escape a value for a JCR-SQL2 string literal (doubles embedded single quotes). Security-relevant:
 * every value interpolated into a query built by this module must be passed through this first.
 */
export function sql(v: string): string {
  return v.replaceAll("'", "''");
}

/**
 * Release timestamp of a version node, full precision - same-day releases must still order by
 * time of day. `uploadDate` is stamped once at upload; the fallback covers versions predating it.
 */
export function releaseStamp(version: JCRNodeWrapper): string {
  return str(version, "uploadDate") || str(version, "jcr:lastModified");
}

/** Release timestamp of a version node as an ISO day "YYYY-MM-DD" for display, or "". */
export function releaseDay(version: JCRNodeWrapper): string {
  return releaseStamp(version).slice(0, 10);
}

/** Read a multi-valued property as a string[] (each value's string form), or []. */
export function strValues(node: JCRNodeWrapper, name: string): string[] {
  if (!node.hasProperty(name)) return [];
  try {
    return node
      .getProperty(name)
      .getValues()
      .map((v) => v.getString());
  } catch {
    return [];
  }
}

/**
 * True when an external provider serves the node: a git-backed module or one of its versions
 * (jahia-store docs/git-backed-modules.md), which the store reads from a repository and never
 * writes. The storefront offers no edit on such a node, only a refresh.
 */
export function isExternalNode(node: JCRNodeWrapper): boolean {
  // JCRNodeWrapper#getProvider exists at runtime; the published typings omit it.
  const provider = (node as unknown as { getProvider(): { isDefault(): boolean } }).getProvider();
  return !provider.isDefault();
}

/**
 * GraphQL workspace enum ("EDIT" | "LIVE") for the workspace this node was read
 * from. Client islands that mutate the node must target the same workspace -
 * forge content uploaded on the live site is created directly in LIVE.
 */
export function jcrWorkspace(node: JCRNodeWrapper): "EDIT" | "LIVE" {
  return node.getSession().getWorkspace().getName() === "live" ? "LIVE" : "EDIT";
}

/**
 * True when the user holds the role of the company that keeps the data of a git-backed module:
 * the permission jahiaForgeManageGitModule on the node of that company (jahia-store
 * docs/companies.md). Such a user refreshes the modules of the company.
 */
export function managesCompanyOf(module: JCRNodeWrapper): boolean {
  try {
    const session = module.getSession();
    const companies = `${module.getResolveSite().getPath()}/companies`;
    if (!session.nodeExists(companies)) return false;
    const iterator = session.getNode(companies).getNodes();
    while (iterator.hasNext()) {
      const company = iterator.nextNode() as unknown as JCRNodeWrapper;
      if (!company.hasNode("modules") || !company.hasPermission("jahiaForgeManageGitModule")) continue;
      const modules = company.getNode("modules").getNodes();
      while (modules.hasNext()) {
        const data = modules.nextNode() as unknown as JCRNodeWrapper;
        if (data.hasProperty("moduleName") && data.getProperty("moduleName").getString() === module.getName()) return true;
      }
    }
  } catch {
    // An unreadable company gives no right.
  }
  return false;
}
