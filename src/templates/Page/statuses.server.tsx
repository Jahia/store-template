import { Area, jahiaComponent } from "@jahia/javascript-modules-library";
import { useTranslation } from "react-i18next";
import { Layout } from "~/templates/Layout";
import { FORGE_STATUSES, forgeStatusLabel } from "~/components/forge/forgeFacets";
import { STATUS_GUIDE_TEMPLATE, statusGuideAnchor } from "~/components/forge/statusGuide";
import styles from "./statuses.module.css";

/**
 * Page template that defines each module status, linked from the Status filter and from the
 * status badge of a module page (statusGuide.ts finds the page by this template name). The
 * definitions come from the `statusGuide.long` locale map. The `main` area below them takes any
 * content an editor adds.
 */
jahiaComponent(
  {
    nodeType: "jnt:page",
    name: STATUS_GUIDE_TEMPLATE,
    displayName: "Store page (module statuses)",
    componentType: "template",
    // SECURITY (SEC-375 / GHSA-g6wp-ghxm-mx76): Layout renders the viewer's own username, as
    // in the default template, so the fragment is cached per user.
    properties: { "cache.perUser": "true" },
  },
  ({ "jcr:title": title }: { "jcr:title"?: string }) => {
    const { t } = useTranslation();
    const heading = title ?? t("statusGuide.title");
    return (
      <Layout title={heading}>
        <section className={styles.guide} data-status-guide="">
          <h1 className={styles.title}>{heading}</h1>
          <p className={styles.intro}>{t("statusGuide.intro")}</p>
          <dl className={styles.list}>
            {FORGE_STATUSES.map((status) => (
              <div
                key={status}
                id={statusGuideAnchor(status)}
                className={styles.item}
                data-status-definition={status}
              >
                <dt className={styles.term}>{forgeStatusLabel(t, status)}</dt>
                <dd className={styles.definition}>{t(`statusGuide.long.${status}`)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <Area name="main" />
      </Layout>
    );
  },
);
