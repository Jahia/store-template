import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import styles from "./Layout.module.css";
import { Document } from "~/templates/Document";
import { Header } from "~/components/chrome/Header";
import { Footer } from "~/components/chrome/Footer";

/** Anchor id of the main landmark, target of the keyboard skip-navigation link. */
const MAIN_ID = "store-main";

/**
 * Store document shell: the HTML document (via Document) plus the site chrome
 * (header / main / footer). Used by every page template that shows the store chrome.
 */
export const Layout = ({ title, children }: { title?: string; children: ReactNode }): JSX.Element => {
  const { t } = useTranslation();

  return (
    <Document title={title}>
      {/* First focusable element: lets keyboard users bypass the header (WCAG 2.4.1). */}
      <a href={`#${MAIN_ID}`} className="sr-only sr-only--focusable">
        {t("chrome.skipToMain")}
      </a>
      <div className={styles.page}>
        <Header />
        <main id={MAIN_ID} className={styles.main}>
          {children}
        </main>
        <Footer />
      </div>
    </Document>
  );
};
