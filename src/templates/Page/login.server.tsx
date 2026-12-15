import { Area, buildNodeUrl, jahiaComponent } from "@jahia/javascript-modules-library";
import { useTranslation } from "react-i18next";
import { Document } from "~/templates/Document";
import { isPublicEdge, LOGIN_TEMPLATE_NAME } from "~/components/chrome/signIn";
import styles from "./login.module.css";

/**
 * Sign-in page template for jnt:page: the HTML document and one `main` area, with no store
 * chrome.
 *
 * It hosts a sign-in component that brings its own landmarks, such as `totpui:authentication`
 * of the `mfa-factors-login-ui` module, which renders a <header>, a <main> and the level-1
 * heading. The default template would wrap these in the <main> of `Layout`, next to its own
 * <h1>: a nested main landmark and two level-1 headings. So this template renders NO <main> and
 * NO <h1> around the area - the component in the area owns both.
 *
 * A request from the public edge gets a notice in place of the area. Sign-in is never offered
 * there (see `isPublicEdge`), and the header hides its sign-in entry for the same reason. The
 * branch is safe to cache: jahia-store puts the edge into every fragment cache key.
 *
 * No `cache.perUser`: unlike the templates built on `Layout`, nothing here shows the viewer.
 */
jahiaComponent(
  {
    nodeType: "jnt:page",
    name: LOGIN_TEMPLATE_NAME,
    displayName: "Store page (sign-in, no header or footer)",
    componentType: "template",
  },
  ({ "jcr:title": title }: { "jcr:title"?: string }, { renderContext }) => {
    const { t } = useTranslation();
    const heading = title || t("chrome.login.signIn");

    if (isPublicEdge(renderContext.getRequest())) {
      // With no store chrome, the notice gives the one way back to the store.
      const site = renderContext.getSite();
      const home = site.getHome();
      return (
        <Document title={heading}>
          <main className={styles.notice} data-login-unavailable="">
            <h1 className={styles.title}>{heading}</h1>
            <p>{t("chrome.login.unavailable")}</p>
            <p>
              <a className={styles.back} href={buildNodeUrl(home || site)}>
                {t("chrome.login.backToStore")}
              </a>
            </p>
          </main>
        </Document>
      );
    }

    return (
      <Document title={heading}>
        <Area name="main" />
      </Document>
    );
  },
);
