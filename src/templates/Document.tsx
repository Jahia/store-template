import type { ReactNode } from "react";
import { AddResources, buildModuleFileUrl, useServerContext } from "@jahia/javascript-modules-library";
// Self-hosted Nunito Sans (variable, weight axis 200-1000, normal). Bundled into
// the module's single style.css; Vite emits the per-subset woff2 into dist/assets
// (served via the module's static-resources). font-display:swap + unicode-range
// mean only the subset a page needs is fetched. The family is wired into
// --font-sans in global.css; the system stack stays as the swap fallback.
import "@fontsource-variable/nunito-sans/wght.css";
import "~/styles/global.css";

/**
 * Language code for <html lang>, derived from the rendered resource's locale
 * (e.g. ForgeEntryDetail reads the same currentResource.getLocale().getLanguage()).
 * Fails soft to "en" if the locale can't be resolved.
 */
function htmlLang(currentResource: { getLocale(): { getLanguage(): string } }): string {
  try {
    return currentResource.getLocale().getLanguage() || "en";
  } catch {
    return "en";
  }
}

/**
 * The HTML document of a store page: <html lang>, <head> (title + the module's single
 * style.css) and <body>. It renders no landmark and no chrome: `Layout` adds the store
 * header, main and footer around its children. The sign-in template adds one area, whose
 * component brings its own landmarks, or a notice with its own main on the public edge.
 */
export const Document = ({ title, children }: { title?: string; children: ReactNode }): JSX.Element => {
  const { renderContext, currentResource } = useServerContext();
  const siteTitle = renderContext.getSite().getTitle();
  const pageTitle = title ? `${title} - ${siteTitle}` : siteTitle || "Jahia Store";
  // Reflect the rendered content language on <html lang> (falls back to "en").
  const lang = htmlLang(currentResource);

  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{pageTitle}</title>
        <AddResources type="css" resources={buildModuleFileUrl("dist/assets/style.css")} />
      </head>
      <body>{children}</body>
    </html>
  );
};
