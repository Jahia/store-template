import { Area, jahiaComponent } from "@jahia/javascript-modules-library";
import { useTranslation } from "react-i18next";
import { Layout } from "~/templates/Layout";
import { forgeStatuses } from "~/components/forge/forgeStatuses";
import { sanitizeHtml } from "~/components/forge/sanitizeHtml";
import { stripHtml } from "~/components/forge/forgeCard";
import { STATUS_GUIDE_TEMPLATE, statusGuideAnchor } from "~/components/forge/statusGuide";
import styles from "./statuses.module.css";

/** Page template that defines each module status, in the order of the status list of the store. */
jahiaComponent(
  {
    nodeType: "jnt:page",
    name: STATUS_GUIDE_TEMPLATE,
    displayName: "Store page (module statuses)",
    componentType: "template",
    // SEC-375: Layout renders the viewer's username.
    properties: { "cache.perUser": "true" },
  },
  ({ "jcr:title": title }: { "jcr:title"?: string }, { currentNode, renderContext }) => {
    const { t } = useTranslation();
    const statuses = forgeStatuses(currentNode.getSession(), renderContext);
    const heading = title || t("statusGuide.title");
    return (
      <Layout title={heading}>
        <section className={styles.guide} data-status-guide="">
          <h1 className={styles.title}>{heading}</h1>
          <p className={styles.intro}>{t("statusGuide.intro")}</p>
          <dl className={styles.list}>
            {statuses.map((status) => {
              const html = stripHtml(status.definition) ? sanitizeHtml(status.definition) : "";
              return (
                <div
                  key={status.value}
                  id={statusGuideAnchor(status.value)}
                  className={styles.item}
                  data-status-definition={status.value}
                >
                  <dt className={styles.term}>{status.label}</dt>
                  {html ? (
                    <dd className={styles.definition} dangerouslySetInnerHTML={{ __html: html }} />
                  ) : (
                    <dd className={styles.definition}>{status.summary || t("statusGuide.noDefinition")}</dd>
                  )}
                </div>
              );
            })}
          </dl>
        </section>
        <Area name="main" />
      </Layout>
    );
  },
);
