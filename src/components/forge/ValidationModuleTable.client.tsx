import { useEffect, useState } from "react";
import { gqlRequest } from "~/lib/graphql";
import styles from "./validation.module.css";
import type { ValidationStatus } from "./validation";

export interface ModuleTableLabels {
  version: string;
  status: string;
  checkAll: string;
  declineReason: string;
  decline: string;
  refresh: string;
  working: string;
  /** "Saving…", shown beside the control in use. */
  saving: string;
  /** "Saved", shown on the line once the page is back. */
  saved: string;
  error: string;
  statuses: Record<ValidationStatus, string>;
}

export interface ModuleTableVersion {
  version: string;
  status: ValidationStatus;
  reason: string;
  checks: { key: string; status: ValidationStatus; comments: string[] }[];
  /** Render-servlet URL of the refreshGitModule action on the node of the version, for a git-backed module. */
  refreshUrl?: string;
}

interface ValidationModuleTableProps {
  siteKey: string;
  moduleName: string;
  /** True when the module is read from a git repository: its refresh reads the repository again. */
  gitBacked: boolean;
  /** The steps of the store, one column each. */
  steps: { key: string; label: string }[];
  versions: ModuleTableVersion[];
  labels: ModuleTableLabels;
}

const ANSWER = /* GraphQL */ `
  mutation AnswerCheck($siteKey: String!, $moduleName: String!, $version: String!, $check: String!, $answer: String!) {
    forge {
      answerValidationCheck(siteKey: $siteKey, moduleName: $moduleName, version: $version, check: $check, answer: $answer) {
        status
      }
    }
  }
`;

const DECLINE = /* GraphQL */ `
  mutation DeclineVersion($siteKey: String!, $moduleName: String!, $version: String!, $reason: String!) {
    forge {
      invalidateVersion(siteKey: $siteKey, moduleName: $moduleName, version: $version, reason: $reason) {
        status
      }
    }
  }
`;

/**
 * POST to an action of Jahia via XMLHttpRequest, so the CSRF guard attaches its token: the guard
 * patches XHR, not fetch. The action answers `{error}` on a failure, with HTTP 200.
 */
function postAction(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.onload = () => {
      let error = "";
      try {
        const parsed: unknown = JSON.parse(xhr.responseText);
        if (parsed !== null && typeof parsed === "object" && typeof (parsed as { error?: unknown }).error === "string") {
          error = (parsed as { error: string }).error.slice(0, 400);
        }
      } catch {
        // non-JSON body: the status says it all
      }
      if (error || xhr.status < 200 || xhr.status >= 300) reject(new Error(error));
      else resolve();
    };
    xhr.onerror = () => reject(new Error(""));
    xhr.send();
  });
}

const VALIDATE_AGAIN = /* GraphQL */ `
  mutation ValidateAgain($siteKey: String!, $moduleName: String!, $version: String!) {
    forge {
      requestValidation(siteKey: $siteKey, moduleName: $moduleName, version: $version) {
        status
      }
    }
  }
`;

/**
 * The versions of one module on the validation dashboard, for a store administrator: one line
 * per version, one checkbox per step of the validation. A box records the answer of the
 * administrator for that step, through the same API as the answer of an assistant, so the
 * checks of the store are untouched. "Check all" approves every step of a version at once,
 * "Decline" rejects the version with a reason that its owner reads on the version, and
 * "Refresh" reads the module again and downloads the archive of the version again. The page
 * reloads after each action.
 */
export default function ValidationModuleTable({
  siteKey,
  moduleName,
  gitBacked,
  steps,
  versions,
  labels,
}: Readonly<ValidationModuleTableProps>) {
  const [busy, setBusy] = useState("");
  // The control in use on the busy line: the key of a step, or "all", "decline", "refresh".
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  // The version whose last action succeeded, kept across the reload that follows it.
  const [saved, setSaved] = useState("");
  const savedKey = `forge-validation-saved:${siteKey}:${moduleName}`;
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    try {
      const done = globalThis.sessionStorage.getItem(savedKey);
      if (done) {
        globalThis.sessionStorage.removeItem(savedKey);
        setSaved(done);
        const timer = globalThis.setTimeout(() => setSaved(""), 6000);
        return () => globalThis.clearTimeout(timer);
      }
    } catch {
      // No session storage: the page shows no confirmation.
    }
    return undefined;
  }, [savedKey]);

  const run = async (version: string, control: string, action: () => Promise<unknown>) => {
    setBusy(version);
    setTarget(control);
    setSaved("");
    setError("");
    try {
      await action();
      try {
        globalThis.sessionStorage.setItem(savedKey, version);
      } catch {
        // No session storage: the page shows no confirmation.
      }
      globalThis.location.reload();
    } catch (e) {
      setBusy("");
      setTarget("");
      setError(e instanceof Error && e.message ? e.message : labels.error);
    }
  };

  const answer = (version: string, check: string, approved: boolean) =>
    gqlRequest(ANSWER, {
      siteKey,
      moduleName,
      version,
      check,
      answer: approved ? "approved: Approved by a store administrator" : "review: Unchecked by a store administrator",
    });

  const checkAll = async (row: ModuleTableVersion) => {
    // One answer per step, in the order of the steps: the status of the version follows the last one.
    for (const step of steps) {
      const check = row.checks.find((c) => c.key === step.key);
      if (check && (check.status !== "approved" || row.status !== "approved")) {
        await answer(row.version, step.key, true);
      }
    }
  };

  return (
    <div data-validation-table={moduleName} data-validation-table-ready={ready ? "true" : undefined}>
      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}
      <div className={styles.feedback} role="status" aria-live="polite" data-validation-feedback={busy ? "saving" : saved ? "saved" : undefined}>
        {busy ? `${labels.saving} ${busy}` : saved ? `${labels.saved} ${saved}` : ""}
      </div>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{labels.version}</th>
            <th scope="col">{labels.status}</th>
            {steps.map((step) => (
              <th scope="col" key={step.key}>
                {step.label}
              </th>
            ))}
            <th scope="col">{labels.checkAll}</th>
            <th scope="col">{labels.declineReason}</th>
            <th scope="col">{labels.refresh}</th>
          </tr>
        </thead>
        <tbody>
          {versions.map((row) => {
            const working = busy === row.version;
            const reason = reasons[row.version] ?? row.reason;
            return (
              <tr
                key={row.version}
                className={working ? styles.rowBusy : saved === row.version ? styles.rowSaved : undefined}
                aria-busy={working}
                data-validation-record={`${moduleName}/${row.version}`}
                data-validation-status={row.status}
              >
                <th scope="row">{row.version}</th>
                <td>
                  <span className={`${styles.badge} ${styles[row.status] ?? ""}`}>
                    {working ? labels.working : labels.statuses[row.status]}
                  </span>
                </td>
                {steps.map((step) => {
                  const check = row.checks.find((c) => c.key === step.key);
                  return (
                    <td key={step.key} data-validation-check={step.key} data-validation-status={check?.status ?? "none"}>
                      {check && working && (target === step.key || target === "all") && (
                        <span className={styles.spinner} aria-hidden="true" />
                      )}
                      {check && !(working && (target === step.key || target === "all")) && (
                        <input
                          type="checkbox"
                          aria-label={`${step.label} ${row.version}`}
                          title={check.comments.join("\n") || labels.statuses[check.status]}
                          checked={check.status === "approved"}
                          disabled={busy !== ""}
                          data-rejected={check.status === "rejected" ? "true" : undefined}
                          onChange={(e) => run(row.version, step.key, () => answer(row.version, step.key, e.target.checked))}
                        />
                      )}
                    </td>
                  );
                })}
                <td>
                  <button
                    type="button"
                    className="store-btn store-btn--sm"
                    data-check-all=""
                    disabled={busy !== "" || row.checks.length === 0}
                    onClick={() => run(row.version, "all", () => checkAll(row))}
                  >
                    {working && target === "all" ? labels.saving : labels.checkAll}
                  </button>
                </td>
                <td>
                  <span className={styles.actions}>
                    <input
                      className={styles.input}
                      type="text"
                      data-decline-reason=""
                      aria-label={`${labels.declineReason} ${row.version}`}
                      value={reason}
                      disabled={busy !== ""}
                      onChange={(e) => setReasons({ ...reasons, [row.version]: e.target.value })}
                    />
                    <button
                      type="button"
                      className="store-btn store-btn--danger store-btn--sm"
                      data-decline=""
                      disabled={busy !== "" || reason.trim() === ""}
                      onClick={() =>
                        run(row.version, "decline", () => gqlRequest(DECLINE, { siteKey, moduleName, version: row.version, reason: reason.trim() }))
                      }
                    >
                      {working && target === "decline" ? labels.saving : labels.decline}
                    </button>
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="store-btn store-btn--ghost store-btn--sm"
                    data-version-refresh=""
                    disabled={busy !== ""}
                    onClick={() =>
                      run(row.version, "refresh", () =>
                        // The refresh of a version of a git-backed module is an action on the node of the version.
                        gitBacked && row.refreshUrl
                          ? postAction(row.refreshUrl)
                          : gqlRequest(VALIDATE_AGAIN, { siteKey, moduleName, version: row.version }),
                      )
                    }
                  >
                    {working && target === "refresh" ? labels.saving : labels.refresh}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
