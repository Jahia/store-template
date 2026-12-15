import {
  buildNodeUrl,
  getChildNodes,
  Island,
  Render,
  useServerContext,
} from "@jahia/javascript-modules-library";
import type { JCRNodeWrapper, JCRSessionWrapper } from "org.jahia.services.content";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import styles from "./detail.module.css";
import { forgeAuthor, forgeCategoryNames, forgeIconUrl, isMediaFile } from "./forgeCard";
import { str, bool, strValues, isExternalNode, jcrWorkspace, managesCompanyOf } from "./nodeProps";
import { sanitizeHtml } from "./sanitizeHtml";
import {
  latestReleaseDate,
  requiredJahiaVersion,
  sortedVersionNodes,
  versionDownloadUrl,
} from "./versions";
import { forgeDependencyGraph } from "./dependencies";
import { pageOf, VERSIONS_PAGE_PARAM, VERSIONS_PAGE_SIZE } from "./paging";
import { forgeCategoryOptions } from "./forgeFacets";
import { editorStatuses, findForgeStatus, forgeStatuses, shownForgeStatus } from "./forgeStatuses";
import StatusTooltipDismiss from "./StatusTooltipDismiss.client";
import { statusGuideAnchor, statusGuideUrl } from "./statusGuide";
import { ReviewedMedal } from "./ReviewedMedal";
import { buildEditorLabels } from "./editorLabels";
import Lightbox from "./Lightbox.client";
import ModuleEditor from "./ModuleEditor.client";
import EditMediaShortcut from "./EditMediaShortcut.client";
import PublishToggle from "./PublishToggle.client";
import DetailTabs from "./DetailTabs.client";
import VersionsDialog from "./VersionsDialog.client";
import GitRefreshButton from "./GitRefreshButton.client";
import GitStatusSelect from "./GitStatusSelect.client";
import ModuleDeleteButton from "./ModuleDeleteButton.client";
import { DetailInfoRail } from "./DetailInfoRail";
import { DetailVersionsDialog } from "./DetailVersionsDialog";
import { DependencyLists } from "./DependencyLists";

interface TabDef {
  id: string;
  label: string;
}

/** Common props for a server-rendered tabpanel that DetailTabs toggles. */
function panelProps(id: string, defaultTab: string) {
  return {
    id: `detail-panel-${id}`,
    role: "tabpanel" as const,
    "aria-labelledby": `detail-tab-${id}`,
    "data-detail-panel": id,
    // SSR hides all but the first panel so the active panel matches on hydration.
    hidden: id !== defaultTab,
  };
}

/** Allowed author-display modes (jnt:forgeModule/Package `authorNameDisplayedAs` choicelist). */
const AUTHOR_DISPLAY_OPTIONS = ["username", "fullName", "organisation"];

/** Path of a named child node, or "" when the module has none. */
function childPath(node: JCRNodeWrapper, name: string): string {
  return node.hasNode(name) ? node.getNode(name).getPath() : "";
}

/** Provider + identifier of the module's video child, or empty strings when it has none. */
function videoSettings(videoNode: JCRNodeWrapper | null): { provider: string; identifier: string } {
  if (!videoNode) return { provider: "", identifier: "" };
  return { provider: str(videoNode, "provider"), identifier: str(videoNode, "identifier") };
}

/** Resolved in the rendered workspace: forge content authored on the live site lives in LIVE. */
function createEntryActionUrl(session: JCRSessionWrapper, repoPath: string): string | null {
  if (!session.nodeExists(repoPath)) return null;
  return `${buildNodeUrl(session.getNode(repoPath)).replace(/\.html$/, "")}.createEntryFromJar.do`;
}

function screenshotItems(node: JCRNodeWrapper): { name: string; url: string }[] {
  if (!node.hasNode("screenshots")) return [];
  // SVG/HTML files are never shown as screenshots (JSTORE-SEC-012).
  return getChildNodes(node.getNode("screenshots"), 20, 0, isMediaFile).map(
    (f) => ({ name: f.getName(), url: buildNodeUrl(f) }),
  );
}

/**
 * Detail of a forge module/package: header, description, video, screenshots
 * (lightbox), versions (rendered via their `default` view, one page at a time),
 * metadata and an in-site editor (owners).
 *
 * Richtext fields (description, license, howToInstall, FAQ) are rendered with
 * dangerouslySetInnerHTML. Defense-in-depth against stored XSS, in layers:
 *   1. every richtext value is sanitized server-side at render via sanitizeHtml()
 *      - this is the only layer that covers ALL write paths, including direct
 *      JCR/GraphQL writes that bypass the editor (SECURITY-571 B2);
 *   2. the in-site editor also sanitizes with DOMPurify on save;
 *   3. a strict CSP is the backstop (see docs/SECURITY-CSP.md).
 */
export function ForgeEntryDetail({ node }: Readonly<{ node: JCRNodeWrapper }>): JSX.Element {
  const { t } = useTranslation();
  const { currentResource, renderContext } = useServerContext();

  // Defense-in-depth publish gate (SECURITY-571 #54). The backend render filter
  // (PublishedModuleFilter, now bound to the shared jmix:forgeElement mixin) is the
  // primary gate and redirects anonymous visitors away from draft entries. This view
  // must not rely on it alone: fail closed BEFORE any sensitive field (description,
  // FAQ, author contact, download URLs…) is read, so an unpublished entry never
  // discloses its detail to a caller who cannot edit it — even if the filter is ever
  // mis-scoped or bypassed. Owners (jcr:write) keep the draft preview.
  if (!bool(node, "published") && !node.hasPermission("jcr:write")) {
    return <></>;
  }

  // Labels for the owner islands are built server-side from t() and passed in as
  // props (the client islands never import react-i18next - they survive hydration
  // regardless of which keys SSR happened to collect).
  const PUBLISH_LABELS = {
    publish: t("publish.module.publish"),
    unpublish: t("publish.module.unpublish"),
    publishing: t("publish.publishing"),
    publishedState: t("publish.publishedState"),
    draftState: t("publish.draftState"),
    error: t("publish.module.error"),
  };

  const statuses = forgeStatuses(node.getSession(), renderContext);
  const storedStatus = str(node, "status");
  const statusChoices = editorStatuses(statuses, storedStatus);
  const EDITOR_LABELS = buildEditorLabels(t);

  const title = str(node, "jcr:title") || node.getName();
  // Richtext fields are sanitized server-side before they reach the DOM (covers
  // direct GraphQL/JCR writes that bypass the editor — SECURITY-571 B2).
  const description = sanitizeHtml(str(node, "description"));
  const license = sanitizeHtml(str(node, "license"));
  const codeRepository = str(node, "codeRepository");
  const shown = storedStatus ? shownForgeStatus(statuses, storedStatus) : undefined;
  const status = shown?.value;
  const statusLabel = shown?.label;
  const statusSummary = shown?.summary;
  // The guide defines only the statuses of the store, so a value that none matches gets no link.
  const statusGuide = findForgeStatus(statuses, storedStatus) ? statusGuideUrl(renderContext.getSite()) : null;
  const StatusBadge = statusGuide ? "a" : "span";
  const icon = forgeIconUrl(node);
  const shots = screenshotItems(node);
  const screenshotsPath = childPath(node, "screenshots");
  const videoNode = node.hasNode("video") ? node.getNode("video") : null;
  const { provider: videoProvider, identifier: videoId } = videoSettings(videoNode);
  // A git-backed module is read from its repository (jahia-store docs/git-backed-modules.md):
  // nothing on it is edited here. The developer who registered it, the administrator of the
  // store and a store administrator refresh it from the repository, or remove it from the store.
  const gitBacked = isExternalNode(node);
  const canEdit = node.hasPermission("jcr:write") && !gitBacked;
  const canRefresh =
    gitBacked &&
    renderContext.isLoggedIn() &&
    (str(node, "jcr:createdBy") === renderContext.getUser().getUsername() ||
      renderContext.getSite().hasPermission("siteAdminForgeSettings") ||
      renderContext.getSite().hasPermission("jahiaForgeModerateModule") ||
      managesCompanyOf(node));
  const nodeUrl = buildNodeUrl(node).replace(/\.html$/, "");
  const refreshActionUrl = `${nodeUrl}.refreshGitModule.do`;
  const GIT_LABELS = {
    refresh: t("detail.git.refresh"),
    refreshing: t("detail.git.refreshing"),
    refreshed: t("detail.git.refreshed"),
    error: t("detail.git.error"),
  };
  const DELETE_LABELS = {
    remove: t(gitBacked ? "detail.delete.unregister" : "detail.delete.remove"),
    confirmPrompt: t(gitBacked ? "detail.delete.confirmUnregister" : "detail.delete.confirmPrompt"),
    confirm: t("detail.delete.confirm"),
    cancel: t("detail.delete.cancel"),
    deleting: t("detail.delete.deleting"),
    error: t("detail.delete.error"),
  };
  // The editors of the module see its drafts: the owner of a local module, and the developer
  // who registered a git-backed one, whose disabled versions are served unpublished. Everyone
  // else only ever sees released versions - mirrors the module-level published gate above.
  const editor = canEdit || canRefresh;
  const versions = sortedVersionNodes(node).filter((v) => editor || bool(v, "published"));
  // Where the browser goes once the module is removed: the My modules page of the site.
  const myModulesUrl = `${renderContext.getSite().getPath()}/home/my-modules.html`;
  // The Versions popup renders one page of these, selected by the URL (SEC-857). The header count,
  // the release date and the latest download still read the whole list.
  const versionsParam = renderContext.getRequest().getParameter(VERSIONS_PAGE_PARAM);
  const versionPage = pageOf(versions, versionsParam, VERSIONS_PAGE_SIZE);
  const language = currentResource.getLocale().getLanguage();
  const published = bool(node, "published");
  const workspace = jcrWorkspace(node);

  // Owners can add a version by uploading its package from this page. The upload
  // posts to createEntryFromJar on modules-repository (resolved in the rendered
  // workspace, exactly like the my-modules upload form), which upserts the module
  // and appends the version. Null for non-owners or if the repo is unavailable.
  const repoPath = `${renderContext.getSite().getPath()}/contents/modules-repository`;
  const session = node.getSession();
  const uploadActionUrl = canEdit ? createEntryActionUrl(session, repoPath) : null;

  // Metadata (editable by owners; shown to everyone in the Information panel).
  // Resolve the editor's category choices from the SAME source as the storefront
  // facet rail + the admin UI: the per-site OSGi forge config's root category
  // (not the legacy JCR `rootCategory` property, which the settings migration left
  // unset — that mismatch is why the editor showed "no categories configured").
  const categoryOptions = forgeCategoryOptions(renderContext.getSite().getSiteKey(), session);
  const categoryValue = strValues(node, "j:defaultCategory");
  const categoryNames = forgeCategoryNames(node);
  const tags = strValues(node, "j:tagList");
  const howToInstall = sanitizeHtml(str(node, "howToInstall"));
  const faq = sanitizeHtml(str(node, "FAQ"));
  const moduleId = node.getName();
  const groupId = str(node, "groupId");
  const author = forgeAuthor(node);
  const authorURL = str(node, "authorURL");
  const released = latestReleaseDate(versions);
  const requiresJahia = requiredJahiaVersion(versions[0]);
  // Prominent download for the newest RELEASED version (mirrors store.jahia.com's title CTA):
  // an editor sees drafts and disabled versions in the list, not in the download button.
  const latest = versions.find((v) => bool(v, "published")) ?? versions[0];
  const latestVersionNumber = latest ? str(latest, "versionNumber") : "";
  const latestDownloadUrl = latest ? versionDownloadUrl(latest) : null;
  // Two queries at most, none for a package; versions[0] is already in hand.
  const { dependencies, dependants } = forgeDependencyGraph(node, versions[0]);

  // The detail sections are grouped into tabs (DetailTabs island) for easier
  // browsing. Only include a tab when it has content; the first one is the SSR
  // default. Overview = description/video/screenshots; Installation = how-to + FAQ.
  const hasOverview = Boolean(description || videoNode || shots.length);
  const hasInstall = Boolean(howToInstall || faq);
  const hasLicense = Boolean(license);
  // The tabs the module declares itself (a git-backed module lists them in its store.json), each
  // a jnt:forgeTab child of `tabs` with a title and a richtext content, in the order of the list.
  const customTabs = node.hasNode("tabs")
    ? getChildNodes(node.getNode("tabs"), 50, 0, (n) => n.isNodeType("jnt:forgeTab")).map((tab) => ({
        id: `tab-${tab.getName()}`,
        label: str(tab, "jcr:title") || tab.getName(),
        html: sanitizeHtml(str(tab, "content")),
      }))
    : [];
  // Versions are no longer a tab — they open in a popup (VersionsDialog) from the header.
  const tabs: TabDef[] = [
    ...(hasOverview ? [{ id: "overview", label: t("detail.tabs.overview") }] : []),
    ...(hasInstall ? [{ id: "install", label: t("detail.tabs.install") }] : []),
    ...(hasLicense ? [{ id: "license", label: t("detail.tabs.license") }] : []),
    ...customTabs.map(({ id, label }) => ({ id, label })),
  ];
  // May be empty (a module with only versions) — guard the tablist + default panel.
  const defaultTab = tabs[0]?.id ?? "";

  return (
    <article className={styles.detail} data-detail="">
      <header className={styles.head}>
        <div className={styles.headIcon}>
          {icon ? (
            <img src={icon} alt="" width="80" height="80" />
          ) : (
            <span className={styles.headIconPlaceholder} aria-hidden="true">
              {title.charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <div className={styles.headMain}>
          <h1 className={styles.title}>{title}</h1>
          <div className={styles.badges}>
            {status && (
              <StatusBadge
                className={clsx(styles.badge, styles.status, statusGuide && styles.statusLink)}
                href={statusGuide ? `${statusGuide}#${statusGuideAnchor(status)}` : undefined}
                data-status={status}
                data-tooltip={statusSummary || undefined}
                aria-describedby={statusSummary ? "detail-status-summary" : undefined}
                tabIndex={!statusGuide && statusSummary ? 0 : undefined}
              >
                <ReviewedMedal status={status} />
                {statusLabel}
              </StatusBadge>
            )}
            {/* The tooltip text, as the accessible description of the badge. */}
            {statusSummary && (
              <span id="detail-status-summary" hidden>
                {statusSummary}
              </span>
            )}
            {statusSummary && <Island component={StatusTooltipDismiss} />}
          </div>
        </div>
        {/* Top-right corner: the latest-version download CTA + the "Versions" popup trigger. */}
        <div className={styles.headActions}>
          {latestDownloadUrl && (
            <a className={styles.headDownload} href={latestDownloadUrl} data-latest-download="">
              {latestVersionNumber
                ? t("detail.downloadVersion", { version: latestVersionNumber })
                : t("detail.download")}
            </a>
          )}
          {versions.length > 0 && (
            <Island
              component={VersionsDialog}
              props={{
                buttonLabel: t("detail.versions.open", { count: versions.length }),
                // A page link of the popup reloads the page: open the popup again on the page asked for.
                openOnLoad: versionsParam !== null,
              }}
            />
          )}
        </div>
      </header>

      {canRefresh && (
        <div className={styles.ownerBar} data-git-bar="">
          <span className={styles.muted}>
            {t("detail.git.readFrom")}{" "}
            {codeRepository ? <a href={codeRepository}>{codeRepository}</a> : null}
          </span>
          <Island
            component={GitStatusSelect}
            props={{
              actionUrl: `${nodeUrl}.setGitModuleStatus.do`,
              status: storedStatus,
              options: statusChoices.map((s) => ({ value: s.value, label: s.label })),
              labels: {
                status: t("detail.git.status"),
                saving: t("detail.git.statusSaving"),
                error: t("detail.git.statusError"),
              },
            }}
          />
          <Island component={GitRefreshButton} props={{ actionUrl: refreshActionUrl, labels: GIT_LABELS }} />
          <Island
            component={ModuleDeleteButton}
            props={{
              path: node.getPath(),
              workspace,
              unregisterActionUrl: `${nodeUrl}.unregisterGitModule.do`,
              backUrl: myModulesUrl,
              title,
              labels: DELETE_LABELS,
            }}
          />
        </div>
      )}

      {canEdit && (
        <div className={styles.ownerBar} data-owner-bar="">
          <Island
            component={PublishToggle}
            props={{ path: node.getPath(), published, workspace, scope: "module", labels: PUBLISH_LABELS }}
          />
          <Island
            component={ModuleEditor}
            props={{
              path: node.getPath(),
              workspace,
              language,
              iconUrl: icon,
              values: {
                "jcr:title": title,
                description,
                howToInstall,
                FAQ: faq,
                license,
                authorEmail: str(node, "authorEmail"),
                authorURL: str(node, "authorURL"),
                codeRepository,
              },
              status: status ?? "",
              statusOptions: statusChoices.map((s) => ({ value: s.value, label: s.label })),
              authorDisplay: str(node, "authorNameDisplayedAs") || "username",
              authorDisplayOptions: AUTHOR_DISPLAY_OPTIONS,
              categoryOptions,
              categoryValue,
              tags,
              screenshotsPath,
              screenshots: shots,
              videoProvider,
              videoId,
              hasVideo: Boolean(videoNode),
              labels: EDITOR_LABELS,
            }}
          />
          <Island
            component={ModuleDeleteButton}
            props={{
              path: node.getPath(),
              workspace,
              unregisterActionUrl: null,
              backUrl: myModulesUrl,
              title,
              labels: DELETE_LABELS,
            }}
          />
        </div>
      )}

      <div className={styles.body}>
        <DetailInfoRail
          moduleId={moduleId}
          groupId={groupId}
          statusLabel={statusLabel}
          categoryNames={categoryNames}
          author={author}
          authorURL={authorURL}
          requiresJahia={requiresJahia}
          released={released}
          codeRepository={codeRepository}
          tags={tags}
        />

        <div className={styles.main}>
          {tabs.length > 0 && (
            <Island component={DetailTabs} props={{ tabs, ariaLabel: t("detail.tabs.ariaLabel") }} />
          )}

      {hasOverview && (
        <div {...panelProps("overview", defaultTab)} className={styles.panel}>
          {description && (
            <div className={styles.richtext} dangerouslySetInnerHTML={{ __html: description }} />
          )}
          {videoNode && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t("detail.sections.video")}</h2>
              <Render node={videoNode} view="default" readOnly />
            </section>
          )}
          {shots.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionTitle}>{t("detail.sections.screenshots")}</h2>
                {/* Screenshots are display-only here; owners jump to the editor's Media tab to
                    manage them (the shortcut island signals the ModuleEditor island to open). */}
                {canEdit && (
                  <Island component={EditMediaShortcut} props={{ label: t("detail.editScreenshots") }} />
                )}
              </div>
              <Island
                component={Lightbox}
                props={{
                  images: shots.map((s) => s.url),
                  labels: {
                    open: t("lightbox.open"),
                    title: t("lightbox.title"),
                    image: t("lightbox.image"),
                    close: t("lightbox.close"),
                    previous: t("lightbox.previous"),
                    next: t("lightbox.next"),
                  },
                }}
              />
            </section>
          )}
        </div>
      )}

      {hasInstall && (
        <div {...panelProps("install", defaultTab)} className={styles.panel}>
          {howToInstall && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t("detail.sections.howToInstall")}</h2>
              <div className={styles.richtext} dangerouslySetInnerHTML={{ __html: howToInstall }} />
            </section>
          )}
          {faq && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t("detail.sections.faq")}</h2>
              <div className={styles.richtext} dangerouslySetInnerHTML={{ __html: faq }} />
            </section>
          )}
        </div>
      )}

      {hasLicense && (
        <div {...panelProps("license", defaultTab)} className={styles.panel}>
          <div className={styles.richtext} dangerouslySetInnerHTML={{ __html: license }} />
        </div>
      )}

      {customTabs.map(({ id, html }) => (
        <div key={id} {...panelProps(id, defaultTab)} className={styles.panel}>
          <div className={styles.richtext} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ))}

          {/* Dependencies, like Versions above, are intentionally not a tab: this section is a
              sibling of the tab panels so it stays visible under every tab, not scoped to one.
              Guarded on EITHER column having content, not rendered unconditionally: most of the
              catalogue predates the `references` property (it is only written at module upload
              time, with no backfill for older entries), so an unconditional render would show an
              empty two-column "NONE / NONE" block on the majority of module pages. The tradeoff is
              that `noneDependencies` / `noneDependants` are reachable only when the OTHER column
              has at least one link - a module with neither never shows this section at all, unlike
              the pre-5.0 page, which always showed both columns. Intentional; do not "fix" by
              rendering unconditionally. */}
          {(dependencies.length > 0 || dependants.length > 0) && (
            <DependencyLists dependencies={dependencies} dependants={dependants} />
          )}
        </div>
      </div>

      <DetailVersionsDialog
        versionPage={versionPage}
        uploadActionUrl={uploadActionUrl}
        backUrl={buildNodeUrl(node)}
      />
    </article>
  );
}
