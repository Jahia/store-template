import { useEffect, useRef, useState } from "react";

interface VersionsDialogProps {
  /** Trigger button label (e.g. "Versions (3)"), computed server-side. */
  buttonLabel: string;
  /** Open the popup once hydrated: the page was loaded from one of the popup's page links. */
  openOnLoad?: boolean;
}

/**
 * Trigger for the "Versions" popup. The dialog itself — the version list and the
 * owner upload-new-version form — is server-rendered as a sibling
 * `<dialog data-versions-dialog>` inside the detail article (its contents include
 * Jahia `<Render>` views + nested islands, which only SSR can produce). This island
 * just opens it via the native `showModal()`, which gives a focus trap, Escape-to-
 * close and an inert backdrop for free; the dialog's own `<form method="dialog">`
 * close button handles closing, and we add backdrop-click-to-close.
 *
 * Islands never import react-i18next — the label is passed in as a prop.
 */
export default function VersionsDialog({ buttonLabel, openOnLoad = false }: Readonly<VersionsDialogProps>): JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = buttonRef.current?.closest("[data-detail]");
    const dialog = root?.querySelector<HTMLDialogElement>("[data-versions-dialog]") ?? null;
    dialogRef.current = dialog;
    // Signal hydration so tests (and users) only trigger the popup once it's wired.
    setReady(true);
    if (!dialog) return;
    // Close when the click lands on the dialog element itself (the backdrop area),
    // not on its content. Escape + the close button are handled natively.
    const onClick = (event: MouseEvent) => {
      if (event.target === dialog) dialog.close();
    };
    dialog.addEventListener("click", onClick);
    if (openOnLoad && !dialog.open && typeof dialog.showModal === "function") dialog.showModal();
    return () => dialog.removeEventListener("click", onClick);
  }, [openOnLoad]);

  const open = () => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.showModal === "function") dialog.showModal();
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      className="store-btn store-btn--ghost"
      onClick={open}
      data-versions-open=""
      data-versions-ready={ready ? "true" : undefined}
    >
      {buttonLabel}
    </button>
  );
}
