import { useEffect, useState } from "react";
import styles from "./upload.module.css";

export interface GitStatusLabels {
  status: string;
  saving: string;
  error: string;
}

interface GitStatusSelectProps {
  /** Render-servlet URL of the setGitModuleStatus action on the module node. */
  actionUrl: string;
  /** The status the module has, and the statuses of the store. */
  status: string;
  options: { value: string; label: string }[];
  labels: GitStatusLabels;
}

/** POST via XMLHttpRequest, which Jahia's CSRF guard patches: same as the refresh button. */
function post(url: string, status: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(`status=${encodeURIComponent(status)}`);
  });
}

function errorOf(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed !== null && typeof parsed === "object") {
      const o = parsed as Record<string, unknown>;
      if (typeof o.error === "string" && o.error.length > 0 && o.error.length <= 400) return o.error;
      if (typeof o.status === "string") return null;
    }
  } catch {
    // non-JSON body: opaque
  }
  return "";
}

/**
 * Status of a git-backed module, client island, shown to those who refresh the module. The node
 * of the module is read-only, so the choice goes to the store through an action, and the page
 * reloads to show the new status.
 */
export default function GitStatusSelect({ actionUrl, status, options, labels }: Readonly<GitStatusSelectProps>) {
  const [value, setValue] = useState(status);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const handleChange = async (next: string) => {
    setValue(next);
    setState("saving");
    setMessage("");
    try {
      const res = await post(actionUrl, next);
      const error = errorOf(res.body);
      if (error === null && res.status >= 200 && res.status < 300) {
        globalThis.location.reload();
        return;
      }
      setValue(status);
      setState("error");
      setMessage(error || labels.error);
    } catch {
      setValue(status);
      setState("error");
      setMessage(labels.error);
    }
  };

  return (
    <div data-git-status-ready={ready ? "true" : undefined}>
      <label>
        <span className={styles.muted}>{labels.status} </span>
        <select
          data-git-status=""
          value={value}
          disabled={state === "saving"}
          onChange={(event) => void handleChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {state === "saving" && <span className={styles.muted}> {labels.saving}</span>}
      {state === "error" && (
        <span role="alert" data-git-status-error="">
          {" "}
          {message}
        </span>
      )}
    </div>
  );
}
