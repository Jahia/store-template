import { jahiaComponent, Render } from "@jahia/javascript-modules-library";
import { useTranslation } from "react-i18next";
import { forgeStatusNodes } from "~/components/forge/forgeStatuses";
import { addSubtreeCacheDependency } from "~/components/forge/renderCache";
import styles from "~/components/forge/status-guide.module.css";

/**
 * The module statuses of a store, in order, each with its definition. A page shows them through a Content
 * reference to the list, and the Status filter links to that page (statusGuide.ts), as a short definition can.
 */
jahiaComponent(
  {
    nodeType: "jnt:forgeModuleStatusList",
    name: "default",
    displayName: "Module statuses",
    componentType: "view",
  },
  ({ "jcr:title": title }: { "jcr:title"?: string }, { currentNode, renderContext }) => {
    const { t } = useTranslation();
    // Adding, removing or moving a status changes the list. Through a reference, the canonical path is the list.
    addSubtreeCacheDependency(currentNode.getCanonicalPath(), renderContext);
    return (
      <section className={styles.guide} data-status-guide="">
        <h2 className={styles.title}>{title || t("statusGuide.title")}</h2>
        <p className={styles.intro}>{t("statusGuide.intro")}</p>
        <div className={styles.list}>
          {forgeStatusNodes(currentNode).map((status) => (
            <Render key={status.getIdentifier()} node={status} view="default" readOnly />
          ))}
        </div>
      </section>
    );
  },
);
