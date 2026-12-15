import { useEffect, useState } from "react";
import { gqlRequest } from "~/lib/graphql";
import styles from "~/components/forge/upload.module.css";

interface GitRepositoryLabels {
  urlLabel: string;
  branchLabel: string;
  /** Label of the dropdown of the groups the module is registered for. */
  groupLabel: string;
  /** Label of the company the module is registered for, when the user has one group only. */
  companyLabel: string;
  submit: string;
  submitting: string;
  missingUrl: string;
  error: string;
}

interface GitRepositoryFormProps {
  /** Render-servlet URL of the registerGitModule action on modules-repository. */
  actionUrl: string;
  /** Where to send the user once the repository is registered (the My modules page). */
  backUrl: string;
  /** The key of the store, to read the groups of the user that a company names. */
  siteKey: string;
  /** Translated labels, computed server-side and passed in (survive hydration). */
  labels: GitRepositoryLabels;
}

interface CompanyGroup {
  group: string;
  companyId: string;
  companyName: string;
}

const MY_GROUPS = /* GraphQL */ `
  query MyCompanyGroups($siteKey: String!) {
    forge {
      myCompanyGroups(siteKey: $siteKey) {
        group
        companyId
        companyName
      }
    }
  }
`;

/**
 * POST a form-encoded body via XMLHttpRequest, so Jahia's CSRF guard attaches the per-page
 * OWASP-CSRFTOKEN header: the guard patches XHR, not fetch nor a plain <form> post. The
 * same reason the upload form posts via XHR.
 */
function postForm(url: string, data: URLSearchParams): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(data.toString());
  });
}

/**
 * The action reports a FAILURE as HTTP 200 with `{error}` and a success as `{module, path}`,
 * so the status alone says nothing: read `error` first. The message is server text, capped.
 */
function parseResult(body: string): { error?: string; module?: string } {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed !== null && typeof parsed === "object") {
      const o = parsed as Record<string, unknown>;
      const out: { error?: string; module?: string } = {};
      if (typeof o.error === "string" && o.error.length > 0 && o.error.length <= 400) out.error = o.error;
      // A `warning` is a registration that left versions out of the validation: shown as the error is.
      else if (typeof o.warning === "string" && o.warning.length > 0) out.error = o.warning.slice(0, 400);
      if (typeof o.module === "string") out.module = o.module;
      return out;
    }
  } catch {
    // non-JSON body: opaque
  }
  return {};
}

/**
 * "Register a git repository" form on the My modules page, client island.
 *
 * A store developer pastes the HTTPS URL of a repository that holds a store.json, and may name
 * the branch that holds it; the store
 * reads it and lists it as a git-backed module, read-only, with the versions the store.json
 * lists. The page reloads on success so the new module shows in the list below.
 *
 * A user who belongs to groups that a company of the store names chooses the group the module is
 * registered for: the company of that group takes the data of the module.
 */
export default function GitRepositoryForm({ actionUrl, backUrl, siteKey, labels }: Readonly<GitRepositoryFormProps>) {
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [branch, setBranch] = useState("");
  // Hydration-ready signal (mirrors FileUploadForm): SSR omits it, set after mount.
  const [ready, setReady] = useState(false);
  const [groups, setGroups] = useState<CompanyGroup[]>([]);
  const [group, setGroup] = useState("");
  useEffect(() => {
    let alive = true;
    gqlRequest<{ forge: { myCompanyGroups: CompanyGroup[] | null } }>(MY_GROUPS, { siteKey })
      .then((data) => {
        const mine = data.forge.myCompanyGroups ?? [];
        if (alive) {
          setGroups(mine);
          setGroup(mine.length > 0 ? mine[0].group : "");
        }
      })
      .catch(() => {
        // No list: the form posts no group, and the store answers with the reason when it needs one.
      })
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [siteKey]);

  const handleSubmit = async () => {
    const value = url.trim();
    if (!/^https?:\/\/\S+$/.test(value)) {
      setStatus("error");
      setMessage(labels.missingUrl);
      return;
    }
    setStatus("submitting");
    setMessage("");
    try {
      const data = new URLSearchParams();
      data.set("gitUrl", value);
      if (branch.trim()) data.set("branch", branch.trim());
      if (group) data.set("companyGroup", group);
      // A member of a company registers on the node of the company, which takes the data of the module.
      const company = groups.find((g) => g.group === group)?.companyId;
      const target = company
        ? actionUrl.replace(/\/contents\/modules-repository(\.registerGitModule\.do)/, `/companies/${encodeURIComponent(company)}$1`)
        : actionUrl;
      const res = await postForm(target, data);
      const result = parseResult(res.body);
      if (result.error) {
        setStatus("error");
        setMessage(result.error);
        return;
      }
      if (res.status >= 200 && res.status < 300 && result.module) {
        globalThis.location.assign(backUrl);
        return;
      }
      setStatus("error");
      setMessage(labels.error);
    } catch {
      setStatus("error");
      setMessage(labels.error);
    }
  };

  return (
    <form
      className={styles.upload}
      data-git-register-ready={ready ? "true" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
    >
      {status === "error" && (
        <div className={styles.error} role="alert">
          {message}
        </div>
      )}
      <div className={styles.field}>
        <label htmlFor="git-repository-url">{labels.urlLabel}</label>
        <input
          id="git-repository-url"
          type="url"
          name="gitUrl"
          inputMode="url"
          placeholder="https://github.com/org/my-module.git"
          size={60}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="git-repository-branch">{labels.branchLabel}</label>
        <input
          id="git-repository-branch"
          type="text"
          name="branch"
          size={30}
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
        />
      </div>
      {groups.length === 1 && (
        // One group only: nothing to choose, the form says which company takes the module.
        <div className={styles.field} data-git-company={groups[0].companyId}>
          <span>{labels.companyLabel}</span>
          <strong>{groups[0].companyName}</strong>
        </div>
      )}
      {groups.length > 1 && (
        <div className={styles.field}>
          <label htmlFor="git-repository-group">{labels.groupLabel}</label>
          <select id="git-repository-group" name="companyGroup" value={group} onChange={(e) => setGroup(e.target.value)}>
            {groups.map((g) => (
              <option key={`${g.companyId}/${g.group}`} value={g.group}>
                {g.group} — {g.companyName}
              </option>
            ))}
          </select>
        </div>
      )}
      <button type="submit" className={styles.btn} disabled={status === "submitting"}>
        {status === "submitting" ? labels.submitting : labels.submit}
      </button>
    </form>
  );
}
