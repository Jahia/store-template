import { useEffect, useRef } from "react";

/**
 * The status tooltips of the module page or of the Status filter that holds it (status-tip.module.css), each a
 * `[data-status-tip]` that holds a trigger with `aria-describedby` and the `[data-status-tip-body]` it names.
 * CSS shows a tooltip on hover and focus. This island also opens it on focus and on a tap of a
 * `[data-tip-toggle]` trigger, and Escape hides it (WCAG 2.2 SC 1.4.13). A hidden tooltip shows again once the
 * pointer and focus leave it. Once bound, it flags the page region `data-tips-ready`.
 */
export default function StatusTips() {
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const scope = markerRef.current?.closest<HTMLElement>("[data-detail], [data-forge-filter]");
    const tips = Array.from(scope?.querySelectorAll<HTMLElement>("[data-status-tip]") ?? []);
    if (!scope || tips.length === 0) return;
    const reset = (tip: HTMLElement) => {
      delete tip.dataset.tipOpen;
      delete tip.dataset.tipDismissed;
    };
    const shown = (tip: HTMLElement) =>
      tip.dataset.tipOpen !== undefined || tip.matches(":hover") || tip.contains(document.activeElement);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      for (const tip of tips.filter(shown)) {
        // Focus on a link of the tooltip goes back to the trigger, which stays in the tab order.
        if (tip.querySelector("[data-status-tip-body]")?.contains(document.activeElement)) {
          tip.querySelector<HTMLElement>("[aria-describedby]")?.focus();
        }
        delete tip.dataset.tipOpen;
        tip.dataset.tipDismissed = "";
      }
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      for (const tip of tips) {
        if (!target || !tip.contains(target)) {
          delete tip.dataset.tipOpen;
        } else if (target.closest("[data-tip-toggle]")) {
          delete tip.dataset.tipDismissed;
          tip.dataset.tipOpen = "";
        }
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      (event.currentTarget as HTMLElement).dataset.tipOpen = "";
    };
    const onFocusOut = (event: FocusEvent) => {
      const tip = event.currentTarget as HTMLElement;
      if (!(event.relatedTarget instanceof Node && tip.contains(event.relatedTarget))) reset(tip);
    };
    const onMouseLeave = (event: MouseEvent) => {
      const tip = event.currentTarget as HTMLElement;
      if (!tip.contains(document.activeElement)) reset(tip);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onClick);
    for (const tip of tips) {
      tip.addEventListener("focusin", onFocusIn);
      tip.addEventListener("focusout", onFocusOut);
      tip.addEventListener("mouseleave", onMouseLeave);
    }
    scope.dataset.tipsReady = "true";
    return () => {
      delete scope.dataset.tipsReady;
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onClick);
      for (const tip of tips) {
        tip.removeEventListener("focusin", onFocusIn);
        tip.removeEventListener("focusout", onFocusOut);
        tip.removeEventListener("mouseleave", onMouseLeave);
      }
    };
  }, []);

  return <span ref={markerRef} hidden data-status-tips="" />;
}
