import { buildNodeUrl, Island, jahiaComponent } from "@jahia/javascript-modules-library";
import { useTranslation } from "react-i18next";
import styles from "~/components/forge/validation.module.css";
import { StatusBadge } from "~/components/forge/ValidationBadge";
import { validationLabels } from "~/components/forge/validationLabels";
import { moduleVersionsOf, validationsOf, type Validation } from "~/components/forge/validation";
import ValidationCheckAnswer from "~/components/forge/ValidationCheckAnswer.client";
import ValidationModuleTable from "~/components/forge/ValidationModuleTable.client";
import { isExternalNode, str } from "~/components/forge/nodeProps";
import { editorStatuses, forgeStatuses } from "~/components/forge/forgeStatuses";
import GitStatusSelect from "~/components/forge/GitStatusSelect.client";

const MODERATE_PERMISSION = "jahiaForgeModerateModule";
/** Names the module whose assistant checks the page shows: the prompts are long, so the page writes them for one module at a time. */
const ASSISTANT_PARAM = "assistant";

/**
 * The validation dashboard of a store (jnt:forgeValidationDashboard), for its administrators:
 * one entry per module, with a table of its versions. A line holds one checkbox per step of the
 * validation, "Check all", the reason a version is declined with, and a refresh of the version.
 * A git-backed module shows its status beside its name, which an administrator changes there.
 * Under the table, a link opens the assistant checks of the module: for each version, the
 * comments of its checks, and for a check that waits its prompt and a box for the answer of the
 * assistant (jahia-store docs/validation.md).
 */
jahiaComponent(
  {
    nodeType: "jnt:forgeValidationDashboard",
    name: "default",
    displayName: "Validation dashboard",
    componentType: "view",
    // The page lists what an administrator may act on, and the prompts; never cache it per role.
    properties: { "cache.perUser": "true", "cache.expiration": "0" },
  },
  (_props: object, { currentNode, renderContext }) => {
    const { t } = useTranslation();
    const site = renderContext.getSite();
    if (!renderContext.isLoggedIn() || !site.hasPermission(MODERATE_PERMISSION)) {
      return <div className={styles.empty}>{t("validation.dashboard.forbidden")}</div>;
    }
    const siteKey = site.getSiteKey();
    const session = currentNode.getSession();
    const labels = validationLabels(t);
    const records = validationsOf(session, siteKey);
    // One entry per module, by name; its versions the newest first.
    const modules = new Map<string, Validation[]>();
    for (const record of records) {
      modules.set(record.moduleName, [...(modules.get(record.moduleName) ?? []), record]);
    }
    const moduleNames = [...modules.keys()].sort((a, b) => a.localeCompare(b));
    const newestFirst = (a: Validation, b: Validation) => b.version.localeCompare(a.version, undefined, { numeric: true });

    const answerLabels = {
      prompt: t("validation.dashboard.prompt"),
      copy: t("validation.dashboard.copy"),
      copied: t("validation.dashboard.copied"),
      answerPlaceholder: t("validation.dashboard.answerPlaceholder"),
      record: t("validation.dashboard.record"),
      recording: t("validation.dashboard.recording"),
      error: t("validation.error"),
    };
    const tableLabels = {
      version: t("validation.dashboard.version"),
      status: t("validation.dashboard.status"),
      checkAll: t("validation.dashboard.checkAll"),
      declineReason: t("validation.dashboard.declineReason"),
      decline: t("validation.dashboard.decline"),
      refresh: t("validation.dashboard.refreshVersion"),
      working: t("validation.requesting"),
      saving: t("validation.dashboard.saving"),
      saved: t("validation.dashboard.saved"),
      error: t("validation.error"),
      statuses: labels.statuses,
    };

    const statuses = forgeStatuses(session, renderContext);
    const statusLabels = {
      status: t("detail.git.status"),
      saving: t("detail.git.statusSaving"),
      error: t("detail.git.statusError"),
    };
    const assistantOf = renderContext.getRequest().getParameter(ASSISTANT_PARAM);

    const urlOf = (node: unknown): string | null => {
      try {
        return node ? buildNodeUrl(node as never) : null;
      } catch {
        return null;
      }
    };

    /** What a version that waits needs beside its line: the comments of its checks and the prompts to answer. */
    const Details = ({ record }: { record: Validation }) => (
      <details
        className={styles.record}
        data-validation-details={`${record.moduleName}/${record.version}`}
        open={record.status === "review" || record.status === "pending"}
      >
        <summary className={styles.recordHead}>
          <span className={styles.recordTitle}>{record.version}</span>
          <StatusBadge status={record.status} label={labels.statuses[record.status]} />
          <span className={styles.meta}>
            {t("validation.dashboard.requestedBy", { user: record.requestedBy, date: record.requestedAt })}
          </span>
        </summary>
        {record.reason && (
          <p className={styles.reason}>
            <strong>{labels.reason}</strong> {record.reason}
          </p>
        )}
        <ul className={styles.checks}>
          {record.checks.map((check) => (
            <li key={check.key} className={styles.check} data-validation-check-details={check.key}>
              <span className={styles.checkLabel}>{check.label}</span>
              <StatusBadge status={check.status} label={labels.statuses[check.status]} />
              {check.updatedAt && (
                <span className={styles.meta}>
                  {check.updatedBy} · {check.updatedAt}
                </span>
              )}
              {check.comments.length > 0 && (
                <ul className={styles.comments}>
                  {check.comments.map((comment, i) => (
                    <li key={i}>{comment}</li>
                  ))}
                </ul>
              )}
              {check.status === "review" && check.prompt && (
                <div style={{ flexBasis: "100%" }}>
                  <Island
                    component={ValidationCheckAnswer}
                    props={{
                      siteKey,
                      moduleName: record.moduleName,
                      version: record.version,
                      checkKey: check.key,
                      prompt: check.prompt,
                      labels: answerLabels,
                    }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </details>
    );

    const Module = ({ name }: { name: string }) => {
      const versions = [...(modules.get(name) ?? [])].sort(newestFirst);
      // One read of the module and of its versions, whatever the number of records.
      const stored = moduleVersionsOf(session, siteKey, name);
      const node = stored?.module ?? null;
      const url = urlOf(node);
      const versionRefreshUrl = (record: Validation): string | undefined => {
        const versionUrl = urlOf(stored?.versions.get(record.version));
        return versionUrl ? `${versionUrl.replace(/\.html$/, "")}.refreshGitModule.do` : undefined;
      };
      // The steps of the store, read from the record that holds the most of them.
      const widest = versions.reduce((a, b) => (b.checks.length > a.checks.length ? b : a), versions[0]);
      return (
        <section className={styles.section} data-validation-module={name} id={`validation-${name}`}>
          <div className={styles.moduleHead}>
            <h2>{url ? <a href={url}>{name}</a> : name}</h2>
            {url && node && isExternalNode(node) && (
              <Island
                component={GitStatusSelect}
                props={{
                  actionUrl: `${url.replace(/\.html$/, "")}.setGitModuleStatus.do`,
                  status: str(node, "status"),
                  options: editorStatuses(statuses, str(node, "status")).map((s) => ({ value: s.value, label: s.label })),
                  labels: statusLabels,
                }}
              />
            )}
          </div>
          <Island
            component={ValidationModuleTable}
            props={{
              siteKey,
              moduleName: name,
              gitBacked: node ? isExternalNode(node) : false,
              steps: widest.checks.map(({ key, label }) => ({ key, label })),
              versions: versions.map((record) => ({
                refreshUrl: versionRefreshUrl(record),
                version: record.version,
                status: record.status,
                reason: record.reason,
                checks: record.checks.map(({ key, status, comments }) => ({ key, status, comments })),
              })),
              labels: tableLabels,
            }}
          />
          {assistantOf === name ? (
            versions.map((record) => <Details key={record.version} record={record} />)
          ) : (
            <a
              className={styles.assistantLink}
              href={`?${ASSISTANT_PARAM}=${encodeURIComponent(name)}#validation-${encodeURIComponent(name)}`}
              data-validation-assistant={name}
            >
              {t("validation.dashboard.assistant")}
            </a>
          )}
        </section>
      );
    };

    return (
      <div className={styles.dashboard} data-validation-dashboard="">
        {moduleNames.length === 0 ? (
          <p className={styles.empty}>{t("validation.dashboard.empty")}</p>
        ) : (
          moduleNames.map((name) => <Module key={name} name={name} />)
        )}
      </div>
    );
  },
);
