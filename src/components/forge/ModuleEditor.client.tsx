import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import clsx from "clsx";
import styles from "./editor.module.css";
import { gqlRequest } from "~/lib/graphql";
import CKEditorField from "./CKEditorField";
import IconUpload, { type IconLabels } from "./IconUpload";
import MetadataFields, { type CategoryOption, type MetadataLabels, type StatusOption } from "./MetadataFields";
import ScreenshotManager, { type ScreenshotLabels } from "./ScreenshotManager.client";
import VideoManager, { type VideoLabels } from "./VideoManager.client";
import { EDIT_MEDIA_EVENT } from "./editMediaEvent";
import { firstTooLong, MAX_RICHTEXT_LENGTH } from "./richtextLimits";

/**
 * Sanitize richtext HTML before it is persisted, so a stored value can never
 * carry script / event-handler / javascript: payloads into the detail page
 * (which renders these fields with dangerouslySetInnerHTML). DOMPurify is the
 * vetted sanitizer required by the security rules; it is imported dynamically so
 * it stays out of the GraalVM SSR bundle and only loads in the browser on save.
 */
async function sanitizeHtml(html: string): Promise<string> {
  const { default: DOMPurify } = await import("dompurify");
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

/** Editable text/richtext fields of a forge module/package (set via jcr setValue). */
export interface EditableValues {
  "jcr:title": string;
  description: string;
  howToInstall: string;
  FAQ: string;
  license: string;
  authorEmail: string;
  authorURL: string;
  codeRepository: string;
}

export interface Labels {
  edit: string;
  save: string;
  saving: string;
  cancel: string;
  saved: string;
  error: string;
  /** Shown when a richtext field is longer than MAX_RICHTEXT_LENGTH; nothing is saved then. */
  tooLong: string;
  discardPrompt: string;
  discard: string;
  keepEditing: string;
  title: string;
  description: string;
  howToInstall: string;
  faq: string;
  license: string;
  authorEmail: string;
  authorURL: string;
  codeRepository: string;
  authorDisplay: string;
  authorDisplayOptions: { username: string; fullName: string; organisation: string };
  tabGeneral: string;
  tabDescription: string;
  tabInstall: string;
  tabLicense: string;
  tabAuthor: string;
  tabMedia: string;
  tablist: string;
  loading: string;
  icon: IconLabels;
  metadata: MetadataLabels;
  screenshotsHeading: string;
  mediaImmediateNote: string;
  screenshots: ScreenshotLabels;
  video: VideoLabels;
}

interface ModuleEditorProps {
  path: string;
  /** GraphQL workspace to mutate - matches the workspace the page is rendered in. */
  workspace: "EDIT" | "LIVE";
  language: string;
  /** Current icon URL (server-rendered), or null. */
  iconUrl: string | null;
  values: EditableValues;
  /** Current status + the choicelist of allowed values. */
  status: string;
  statusOptions: StatusOption[];
  /** Current author-display mode + the choicelist of allowed values (authorNameDisplayedAs). */
  authorDisplay: string;
  authorDisplayOptions: string[];
  /** Categories available on the site, and the module's current selection (UUIDs). */
  categoryOptions: CategoryOption[];
  categoryValue: string[];
  /** Current free-text tags (j:tagList). */
  tags: string[];
  /** Screenshots: the list node path + the current image files (name + URL). */
  screenshotsPath: string;
  screenshots: { name: string; url: string }[];
  /** Video: current provider ("youtube"|"vimeo"|"") + identifier, and whether the node exists. */
  videoProvider: string;
  videoId: string;
  hasVideo: boolean;
  labels: Labels;
}

/**
 * `ws` is a server-computed enum ("EDIT" | "LIVE"), never user input, so
 * interpolating it is safe. The write MUST target the workspace the page is
 * rendered in: forge content authored on the live site lives in LIVE, so a
 * default-workspace (EDIT) write would not find the node.
 */
const setI18nProperty = (ws: "EDIT" | "LIVE") => /* GraphQL */ `
  mutation SetI18nProperty($path: String!, $name: String!, $value: String!, $language: String!) {
    jcr(workspace: ${ws}) {
      mutateNode(pathOrId: $path) {
        mutateProperty(name: $name) { setValue(value: $value, language: $language) }
      }
    }
  }
`;

/** Single-value, non-internationalized property (e.g. status). */
const setPlainProperty = (ws: "EDIT" | "LIVE") => /* GraphQL */ `
  mutation SetPlainProperty($path: String!, $name: String!, $value: String!) {
    jcr(workspace: ${ws}) {
      mutateNode(pathOrId: $path) {
        mutateProperty(name: $name) { setValue(value: $value) }
      }
    }
  }
`;

/** Multi-valued property (category weakreferences / tag strings). */
const setMultiValues = (ws: "EDIT" | "LIVE") => /* GraphQL */ `
  mutation SetMultiValues($path: String!, $name: String!, $type: JCRPropertyType!, $values: [String!]!) {
    jcr(workspace: ${ws}) {
      mutateNode(pathOrId: $path) {
        mutateProperty(name: $name) { setValues(type: $type, values: $values) }
      }
    }
  }
`;

interface FieldDef {
  key: keyof EditableValues;
  labelKey: keyof Labels;
  /** richtext fields use CKEditorField + DOMPurify; the rest are single-line inputs. */
  richtext?: boolean;
}

interface TabDef {
  id: string;
  labelKey: keyof Labels;
  fields: FieldDef[];
  /** General tab also hosts the metadata controls + the icon upload. */
  withMetadata?: boolean;
  withIcon?: boolean;
  /** Media tab hosts the screenshot manager + the video manager. */
  withMedia?: boolean;
  /** Author tab also hosts the author-display (authorNameDisplayedAs) selector. */
  withAuthorDisplay?: boolean;
}

// Tabs group the fields by concern - the better ergonomy that the legacy edit
// screen had. The field keys map 1:1 to JCR properties.
const TABS: TabDef[] = [
  {
    id: "general",
    labelKey: "tabGeneral",
    withMetadata: true,
    withIcon: true,
    fields: [{ key: "jcr:title", labelKey: "title" }],
  },
  { id: "description", labelKey: "tabDescription", fields: [{ key: "description", labelKey: "description", richtext: true }] },
  {
    id: "install",
    labelKey: "tabInstall",
    fields: [
      { key: "howToInstall", labelKey: "howToInstall", richtext: true },
      { key: "FAQ", labelKey: "faq", richtext: true },
    ],
  },
  { id: "license", labelKey: "tabLicense", fields: [{ key: "license", labelKey: "license", richtext: true }] },
  { id: "media", labelKey: "tabMedia", withMedia: true, fields: [] },
  {
    id: "author",
    labelKey: "tabAuthor",
    withAuthorDisplay: true,
    fields: [
      { key: "authorEmail", labelKey: "authorEmail" },
      { key: "authorURL", labelKey: "authorURL" },
      { key: "codeRepository", labelKey: "codeRepository" },
    ],
  },
];

const ALL_FIELDS: FieldDef[] = TABS.flatMap((t) => t.fields);

interface FieldUpdate {
  field: FieldDef;
  value: string;
}

/**
 * The values to save for the changed fields, richtext sanitized, or the key of the first richtext
 * value longer than MAX_RICHTEXT_LENGTH. The page shows a field up to that length, so a longer one
 * is refused before anything is saved rather than stored and cut on display.
 */
async function fieldUpdates(
  changed: readonly FieldDef[],
  draft: EditableValues,
): Promise<{ updates: FieldUpdate[]; tooLong: keyof EditableValues | null }> {
  const updates: FieldUpdate[] = [];
  for (const field of changed) {
    const raw = draft[field.key] ?? "";
    updates.push({ field, value: field.richtext ? await sanitizeHtml(raw) : raw });
  }
  const tooLong = firstTooLong(
    updates
      .filter((update) => update.field.richtext)
      .map((update) => ({ key: update.field.key, html: update.value, max: MAX_RICHTEXT_LENGTH })),
  );
  return { updates, tooLong };
}

/** Order-insensitive equality of two id/string lists. */
const sameSet = (a: string[], b: string[]): boolean =>
  a.length === b.length && [...a].sort((x, y) => x.localeCompare(y)).join("\u0000") === [...b].sort((x, y) => x.localeCompare(y)).join("\u0000");

/**
 * In-site editor for a module's metadata - the React replacement for the legacy
 * detailv3-edit JSP. Visible only to users with jcr:write (the server gates
 * rendering). Fields are grouped into accessible tabs; the General tab also edits
 * status (choicelist), categories (the site's category tree) and free-text tags.
 * Each changed value is saved via the generic jcr setValue/setValues mutations
 * (session-authenticated, JCR ACLs apply), then a deterministic "Saved" state is
 * shown.
 *
 * Richtext fields use CKEditor 5 from the deployed richtext-ckeditor5 module
 * (CKEditorField); their HTML is sanitized with DOMPurify before persisting.
 */
export default function ModuleEditor({
  path,
  workspace,
  language,
  iconUrl,
  values,
  status: statusProp,
  statusOptions,
  authorDisplay: authorDisplayProp,
  authorDisplayOptions,
  categoryOptions,
  categoryValue,
  tags: tagsProp,
  screenshotsPath,
  screenshots,
  videoProvider,
  videoId,
  hasVideo,
  labels,
}: Readonly<ModuleEditorProps>) {
  const [open, setOpen] = useState(false);
  // A save reloads the page, so the server-rendered props ARE the baseline for
  // "only push changed fields" - no separate last-saved state to track.
  const [draft, setDraft] = useState<EditableValues>(values);
  const [statusValue, setStatusValue] = useState(statusProp);
  const [authorDisplayValue, setAuthorDisplayValue] = useState(authorDisplayProp);
  const [cats, setCats] = useState<string[]>(categoryValue);
  const [tags, setTags] = useState<string[]>(tagsProp);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "tooLong">("idle");
  // A refused save shows its message at the top of the form, which a long field can push out of
  // view: move the focus there, which also scrolls it into view.
  const tooLongRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (saveState === "tooLong") tooLongRef.current?.focus();
  }, [saveState]);
  // Cancel asks for confirmation only when there are unsaved field edits (see requestCancel).
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [active, setActive] = useState<string>(TABS[0].id);
  // Hydration-ready signal: SSR/initial render omit it; set after mount so
  // callers (and tests) can wait until the click handler is attached.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Cross-island: the detail page's "Edit screenshots" shortcut (a separate island)
  // asks us to open on the Media tab. Opening never discards edits — it just reveals
  // the editor and switches tab — then scrolls the editor into view + focuses Media.
  useEffect(() => {
    const openOnMedia = () => {
      setConfirmingCancel(false);
      setOpen(true);
      setActive("media");
      requestAnimationFrame(() => {
        rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        tabRefs.current.media?.focus();
      });
    };
    globalThis.addEventListener(EDIT_MEDIA_EVENT, openOnMedia);
    return () => globalThis.removeEventListener(EDIT_MEDIA_EVENT, openOnMedia);
  }, []);

  const update = (key: keyof EditableValues, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const toggleCategory = (uuid: string) =>
    setCats((current) =>
      current.includes(uuid) ? current.filter((c) => c !== uuid) : [...current, uuid],
    );

  // Tablist keyboard support (WAI-ARIA): arrows move + select, Home/End jump.
  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = TABS.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = index === last ? 0 : index + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = index === 0 ? last : index - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    const id = TABS[next].id;
    setActive(id);
    tabRefs.current[id]?.focus();
  };

  const resetDraft = () => {
    setDraft(values);
    setStatusValue(statusProp);
    setAuthorDisplayValue(authorDisplayProp);
    setCats(categoryValue);
    setTags(tagsProp);
    setSaveState("idle");
    setConfirmingCancel(false);
    setActive(TABS[0].id);
    setOpen(false);
  };

  /** True when any draft field (text/richtext, status, author display, categories, tags) differs
      from the server-rendered baseline — i.e. there are unsaved edits worth confirming a discard. */
  const isDirty = () =>
    JSON.stringify(draft) !== JSON.stringify(values) ||
    statusValue !== statusProp ||
    authorDisplayValue !== authorDisplayProp ||
    !sameSet(cats, categoryValue) ||
    !sameSet(tags, tagsProp);

  // Cancel closes the editor immediately when nothing changed; otherwise it asks before discarding
  // (the floppy Save and × Cancel sit side-by-side, so a stray click must not silently lose edits).
  const requestCancel = () => {
    if (isDirty()) setConfirmingCancel(true);
    else resetDraft();
  };

  const handleSave = async () => {
    setSaveState("saving");
    try {
      // Text + richtext fields (internationalized).
      const changed = ALL_FIELDS.filter((f) => draft[f.key] !== values[f.key]);
      const { updates, tooLong } = await fieldUpdates(changed, draft);
      if (tooLong !== null) {
        // Show the tab of the field to shorten, with the message.
        setActive(TABS.find((t) => t.fields.some((f) => f.key === tooLong))?.id ?? active);
        setSaveState("tooLong");
        return;
      }
      for (const { field, value } of updates) {
        await gqlRequest(setI18nProperty(workspace), { path, name: field.key, value, language });
      }
      // Status (non-i18n single value).
      if (statusValue !== statusProp) {
        await gqlRequest(setPlainProperty(workspace), { path, name: "status", value: statusValue });
      }
      // Author-display mode (non-i18n single value).
      if (authorDisplayValue !== authorDisplayProp) {
        await gqlRequest(setPlainProperty(workspace), {
          path,
          name: "authorNameDisplayedAs",
          value: authorDisplayValue,
        });
      }
      // Categories (multi-valued weakreference, by UUID).
      if (!sameSet(cats, categoryValue)) {
        await gqlRequest(setMultiValues(workspace), {
          path,
          name: "j:defaultCategory",
          type: "WEAKREFERENCE",
          values: cats,
        });
      }
      // Tags (multi-valued string).
      if (!sameSet(tags, tagsProp)) {
        await gqlRequest(setMultiValues(workspace), {
          path,
          name: "j:tagList",
          type: "STRING",
          values: tags,
        });
      }
    } catch {
      // Surfaced via the error state below; no console logging in production.
      setSaveState("error");
      return;
    }
    // The edited values (title, description, status, category, tags, …) are server-rendered
    // OUTSIDE this island, so reload to reflect them immediately instead of requiring a manual
    // refresh. All mutations have resolved above. Kept OUTSIDE the try so an exception from
    // reload() can't flip a fully-successful save to the "error" state (SECURITY-571 blind review).
    globalThis.location.reload();
  };

  const activeTab = TABS.find((t) => t.id === active) ?? TABS[0];

  return (
    <div
      ref={rootRef}
      className={clsx(styles.editor, open && styles.editorOpen)}
      data-editor-ready={ready ? "true" : undefined}
    >
      {!open && (
        <div className={styles.bar}>
          <button type="button" className="store-btn store-btn--ghost" onClick={() => setOpen(true)}>
            {labels.edit}
          </button>
          {saveState === "saved" && <output className={styles.saved}>{labels.saved}</output>}
        </div>
      )}
      {open && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          {saveState === "error" && (
            <div className={styles.error} role="alert">
              {labels.error}
            </div>
          )}
          {saveState === "tooLong" && (
            <div ref={tooLongRef} className={styles.error} role="alert" tabIndex={-1} data-editor-too-long="">
              {labels.tooLong}
            </div>
          )}

          {confirmingCancel && (
            <div className={styles.confirmBar} role="alertdialog" aria-label={labels.discardPrompt}>
              <span>{labels.discardPrompt}</span>
              <span className={styles.confirmBarActions}>
                <button
                  type="button"
                  className="store-btn store-btn--danger store-btn--sm"
                  onClick={resetDraft}
                >
                  {labels.discard}
                </button>
                <button
                  type="button"
                  className="store-btn store-btn--ghost store-btn--sm"
                  onClick={() => setConfirmingCancel(false)}
                  autoFocus
                >
                  {labels.keepEditing}
                </button>
              </span>
            </div>
          )}

          <div className={styles.tabBar}>
            <div className={styles.tablist} role="tablist" aria-label={labels.tablist}>
              {TABS.map((tab, index) => {
                const selected = tab.id === active;
                // Only the active tab's panel is in the DOM, so only the active tab sets
                // aria-controls — a dangling reference is an ARIA error in NVDA/Firefox (WCAG 4.1.2).
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={selected}
                    aria-controls={selected ? `panel-${tab.id}` : undefined}
                    tabIndex={selected ? 0 : -1}
                    className={clsx(styles.tab, selected && styles.tabActive)}
                    onClick={() => setActive(tab.id)}
                    onKeyDown={(e) => onTabKeyDown(e, index)}
                  >
                    {labels[tab.labelKey] as string}
                  </button>
                );
              })}
            </div>
            {/* Save / Cancel as icon buttons in the top-right corner. aria-label
                carries the accessible name; the visible tooltip comes from
                data-tooltip (shown on hover + keyboard focus, see editor.module.css). */}
            <div className={styles.actions}>
              <button
                type="submit"
                className={clsx("store-btn", "store-btn--primary", styles.iconBtn)}
                disabled={saveState === "saving"}
                aria-label={saveState === "saving" ? labels.saving : labels.save}
                data-tooltip={saveState === "saving" ? labels.saving : labels.save}
                data-editor-save
              >
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                  {/* Floppy-disk "save" glyph: beveled body, top shutter, bottom label. */}
                  <path
                    d="M3 2.25h7.19a1 1 0 0 1 .71.3l2.05 2.05a1 1 0 0 1 .3.71V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.25a1 1 0 0 1 1-1z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M5 2.5v3.25h4.5V2.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinejoin="round"
                  />
                  <rect
                    x="4.75"
                    y="8.5"
                    width="6.5"
                    height="5.25"
                    rx="0.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                </svg>
              </button>
              <button
                type="button"
                className={clsx("store-btn", "store-btn--ghost", styles.iconBtn)}
                disabled={saveState === "saving"}
                onClick={requestCancel}
                aria-label={labels.cancel}
                data-tooltip={labels.cancel}
                data-editor-cancel
              >
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                  <path
                    d="M4 4l8 8M12 4l-8 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </div>

          <div
            role="tabpanel"
            id={`panel-${activeTab.id}`}
            aria-labelledby={`tab-${activeTab.id}`}
            className={styles.panel}
          >
            {activeTab.fields.map((f) => {
              const fieldId = `edit-${String(f.key).replaceAll(":", "-")}`;
              return (
                <div key={f.key} className={styles.field}>
                  <label htmlFor={fieldId}>{labels[f.labelKey] as string}</label>
                  {f.richtext ? (
                    <CKEditorField
                      id={fieldId}
                      value={draft[f.key] ?? ""}
                      ariaLabel={labels[f.labelKey] as string}
                      loadingLabel={labels.loading}
                      onChange={(html) => update(f.key, html)}
                    />
                  ) : (
                    <input
                      id={fieldId}
                      value={draft[f.key] ?? ""}
                      onChange={(e) => update(f.key, e.target.value)}
                    />
                  )}
                </div>
              );
            })}

            {activeTab.withAuthorDisplay && (
              <div className={styles.field}>
                <label htmlFor="edit-author-display">{labels.authorDisplay}</label>
                <select
                  id="edit-author-display"
                  className={styles.select}
                  value={authorDisplayValue}
                  onChange={(e) => setAuthorDisplayValue(e.target.value)}
                >
                  {authorDisplayOptions.map((option) => (
                    <option key={option} value={option}>
                      {labels.authorDisplayOptions[
                        option as keyof Labels["authorDisplayOptions"]
                      ] ?? option}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTab.withMetadata && (
              <MetadataFields
                statusValue={statusValue}
                statusOptions={statusOptions}
                onStatusChange={setStatusValue}
                categoryOptions={categoryOptions}
                selectedCategories={cats}
                onCategoryToggle={toggleCategory}
                tags={tags}
                onTagsChange={setTags}
                labels={labels.metadata}
              />
            )}

            {activeTab.withIcon && (
              <IconUpload path={path} workspace={workspace} iconUrl={iconUrl} labels={labels.icon} />
            )}

            {activeTab.withMedia && (
              <>
                {/* Media changes (screenshots, video) persist immediately, unlike the other tabs
                    which only save on Save — call that out so the model isn't surprising. */}
                <p className={styles.muted}>{labels.mediaImmediateNote}</p>
                <section className={styles.media}>
                  <h3 className={styles.mediaHeading}>{labels.screenshotsHeading}</h3>
                  <ScreenshotManager
                    path={screenshotsPath}
                    workspace={workspace}
                    items={screenshots}
                    labels={labels.screenshots}
                  />
                </section>
                <VideoManager
                  path={path}
                  workspace={workspace}
                  provider={videoProvider}
                  identifier={videoId}
                  hasVideo={hasVideo}
                  labels={labels.video}
                />
              </>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
