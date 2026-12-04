"use client";

import { useLayoutEffect, useRef } from "react";
import { animate } from "motion";
import { AlertTriangle, X } from "lucide-react";
import { useScaleBounce } from "@/src/shared/hooks/useAnimations";


/**
 * Modal confirmation dialog with a scale-in animation and 3 visual variants.
 *
 * Features:
 * - Overlay backdrop with blur and click-to-dismiss
 * - Scale entrance (0.96→1, 200ms ease-out) via {@link useScaleBounce}
 * - Shrink-out exit animation on confirm or cancel
 * - 3 variants: danger (red), warning (blue), info (blue)
 *
 * @example
 * ```tsx
 * <ConfirmationDialog
 *   isOpen={showDelete}
 *   title="Eliminar sesión"
 *   message="Esta acción no se puede deshacer."
 *   variant="danger"
 *   onConfirm={handleDelete}
 *   onCancel={() => setShowDelete(false)}
 * />
 * ```
 */

interface ConfirmationDialogProps {
  /** Whether the dialog is visible */
  isOpen: boolean;
  /** Dialog heading */
  title: string;
  /** Explanatory body text */
  message: string;
  /** Label for the confirm action button. Default: "Confirmar" */
  confirmText?: string;
  /** Label for the cancel button. Default: "Cancelar" */
  cancelText?: string;
  /** Visual style variant. Default: "warning" */
  variant?: "danger" | "warning" | "info";
  /** Called when the user confirms */
  onConfirm: () => void;
  /** Called when the user cancels or clicks outside */
  onCancel: () => void;
}

export function ConfirmationDialog({
  isOpen,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  variant = "warning",
  onConfirm,
  onCancel
}: ConfirmationDialogProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useScaleBounce(dialogRef, { fromScale: 0.96, duration: 0.2 });

  useLayoutEffect(() => {
    if (!isOpen || !overlayRef.current) return;
    overlayRef.current.style.opacity = "0";
    const a = animate(overlayRef.current, { opacity: [0, 1] }, { duration: 0.2, ease: [0.23, 1, 0.32, 1] });
    return () => a.complete();
  }, [isOpen]);

  // The action runs first; the exit is only a quick fade so nothing waits on it.
  const exit = (then: () => void) => {
    then();
    const els = [dialogRef.current, overlayRef.current].filter((el): el is HTMLDivElement => el !== null);
    if (els.length) animate(els, { opacity: 0 }, { duration: 0.15, ease: [0.23, 1, 0.32, 1] });
  };
  const handleClose = () => exit(onCancel);
  const handleConfirm = () => exit(onConfirm);

  if (!isOpen) return null;

  const variants = {
    danger: {
      icon: "bg-c-red-soft text-c-red",
      button: "bg-c-red-soft border border-c-red-border text-c-red hover:bg-c-red-soft",
    },
    warning: {
      icon: "bg-c-amber-soft text-c-amber",
      button: "bg-c-blue-soft border border-c-blue-border text-c-blue",
    },
    info: {
      icon: "bg-c-blue-soft text-c-blue",
      button: "bg-c-blue-soft border border-c-blue-border text-c-blue",
    },
  };

  const config = variants[variant];

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[380px] rounded-panel border border-c-border bg-c-surface p-[20px] shadow-card"
      >
        {/* Close button */}
        <button
          onClick={handleClose}
          className="absolute right-[12px] top-[12px] rounded-btn p-[4px] text-c-muted transition-colors hover:bg-c-surface-2 hover:text-c-text"
        >
          <X className="h-[14px] w-[14px]" />
        </button>

        {/* Icon */}
        <div className={`flex h-[36px] w-[36px] items-center justify-center rounded-panel ${config.icon}`}>
          <AlertTriangle className="h-[18px] w-[18px]" />
        </div>

        {/* Content */}
        <div className="mt-[12px]">
          <h3 className="text-[14px] font-semibold text-c-text">
            {title}
          </h3>
          <p className="mt-[6px] text-[12px] leading-relaxed text-c-muted">
            {message}
          </p>
        </div>

        {/* Actions */}
        <div className="mt-[16px] flex gap-[8px]">
          <button
            onClick={handleClose}
            className="flex-1 rounded-btn border border-c-border px-[14px] py-[7px] text-[12px] font-medium text-c-muted transition-colors hover:bg-c-surface-2"
          >
            {cancelText}
          </button>
          <button
            onClick={handleConfirm}
            className={`flex-1 rounded-btn px-[14px] py-[7px] text-[12px] font-medium transition-colors ${config.button}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
