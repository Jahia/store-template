import { useEffect, useRef } from "react";

/**
 * Escape hides the status tooltip of the module page, which covers the content below the header
 * (WCAG 2.2 SC 1.4.13). The tooltip shows again once the pointer leaves the badge or the badge loses focus.
 */
export default function StatusTooltipDismiss() {
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const badge = markerRef.current?.closest("[data-detail]")?.querySelector<HTMLElement>("header [data-tooltip]");
    if (!badge) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape" && badge.matches(":hover, :focus")) badge.dataset.tooltipDismissed = "";
    };
    const restore = () => delete badge.dataset.tooltipDismissed;
    document.addEventListener("keydown", dismiss);
    badge.addEventListener("mouseleave", restore);
    badge.addEventListener("blur", restore);
    return () => {
      document.removeEventListener("keydown", dismiss);
      badge.removeEventListener("mouseleave", restore);
      badge.removeEventListener("blur", restore);
    };
  }, []);

  return <span ref={markerRef} hidden data-status-tooltip-dismiss="" />;
}
