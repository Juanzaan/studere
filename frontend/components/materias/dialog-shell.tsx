"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal shell for the materia dialogs (new, rename, merge, delete, move):
 * the confirmation dialog's look (overlay, panel, close button), with a
 * title that names the dialog, Escape and a click outside to close, focus
 * kept inside while open and given back to the opener on close.
 */
export function DialogShell({
  title,
  description,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`relative max-h-[90dvh] w-full overflow-y-auto rounded-panel border border-c-border bg-c-surface p-5 shadow-card animate-scale-in ${wide ? "max-w-[520px]" : "max-w-[400px]"}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="tap absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-btn text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
        >
          <X className="h-[14px] w-[14px]" />
        </button>
        <h2 id={titleId} className="pr-10 font-serif text-[18px] font-medium leading-snug text-c-text">
          {title}
        </h2>
        {description && <div className="mt-1.5 text-[12px] leading-relaxed text-c-muted">{description}</div>}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/** The two buttons at the foot of a dialog. */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{children}</div>;
}

export const secondaryButton =
  "tap inline-flex min-h-10 items-center justify-center gap-1.5 rounded-btn border border-c-border px-3.5 py-1.5 text-[12px] font-medium text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring sm:min-h-0";
export const primaryButton =
  "tap inline-flex min-h-10 items-center justify-center gap-1.5 rounded-btn border border-c-blue-border bg-c-blue-soft px-3.5 py-1.5 text-[12px] font-medium text-c-blue transition-colors hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0";
export const dangerButton =
  "tap inline-flex min-h-10 items-center justify-center gap-1.5 rounded-btn border border-c-red-border bg-c-red-soft px-3.5 py-1.5 text-[12px] font-medium text-c-red transition-colors hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring sm:min-h-0";
export const fieldClass =
  "h-10 w-full rounded-input border border-c-border bg-c-surface px-3 text-[13px] text-c-text outline-hidden placeholder:text-c-muted focus-visible:ring-2 focus-visible:ring-c-ring";
export const labelClass = "mb-1 block text-[11px] font-medium text-c-muted";
