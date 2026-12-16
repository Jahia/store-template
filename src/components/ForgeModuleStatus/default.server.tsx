import { jahiaComponent } from "@jahia/javascript-modules-library";
import { useTranslation } from "react-i18next";
import { stripHtml } from "~/components/forge/forgeCard";
import { forgeStatus } from "~/components/forge/forgeStatuses";
import { sanitizeHtml } from "~/components/forge/sanitizeHtml";
import { statusGuideAnchor } from "~/components/forge/statusGuide";
import styles from "~/components/forge/status-guide.module.css";

/**
 * A module status: its title and its rich-text definition. The short definition of a status can link to its
 * anchor. A status with no definition shows its short definition.
 */
jahiaComponent(
  {
    nodeType: "jnt:forgeModuleStatus",
    name: "default",
    displayName: "Module status",
    componentType: "view",
  },
  (_props: object, { currentNode }) => {
    const { t } = useTranslation();
    const status = forgeStatus(currentNode);
    // A status with no definition shows its short definition, whose anchors point into this page.
    const text = stripHtml(status.definition) ? status.definition : status.summary;
    const html = stripHtml(text) ? sanitizeHtml(text) : "";
    return (
      <div id={statusGuideAnchor(status.value)} className={styles.item} data-status-definition={status.value}>
        <h3 className={styles.term}>{status.label}</h3>
        {html ? (
          <div className={styles.definition} dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <p className={styles.definition}>{t("statusGuide.noDefinition")}</p>
        )}
      </div>
    );
  },
);
