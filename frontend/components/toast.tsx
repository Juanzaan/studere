"use client";

import { useRef, useEffect } from "react";
import { animate } from "motion";
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from "lucide-react";
import { useSlideIn } from "@/src/shared/hooks/useAnimations";


/** Toast notification variant types. */
export type ToastType = "success" | "error" | "info" | "warning";

/** Props for an individual Toast notification. */
export interface ToastProps {
  /** Unique identifier for this toast instance */
  id: string;
  /** Visual variant (determines icon and color theme) */
  type: ToastType;
  /** Bold title text */
  title: string;
  /** Optional secondary message */
  message?: string;
  /** Auto-dismiss duration in ms. Default: 5000 */
  duration?: number;
  /** Optional button, such as "Deshacer"; clicking it also closes the toast */
  action?: { label: string; onClick: () => void };
  /** Callback to remove this toast from the stack */
  onClose: (id: string) => void;
}

/**
 * Individual toast notification with slide-in animation, progress bar,
 * and auto-dismiss.
 *
 * Features:
 * - Slide in from the right (24px, 200ms) using Motion
 * - Progress bar that shrinks over `duration` then auto-closes
 * - Close button with shrink-out animation
 * - Themed icon and border per type (teal/red/amber/blue)
 *
 * @param {ToastProps} props
 */
export function Toast({ id, type, title, message, duration = 5000, action, onClose }: ToastProps) {
  const toastRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useSlideIn(toastRef, 'right', { distance: 24, duration: 0.2 });

  const handleClose = () => {
    const el = toastRef.current;
    if (!el) return onClose(id);
    animate(el, { opacity: 0, x: 24 }, { duration: 0.15, ease: [0.23, 1, 0.32, 1] }).then(() => onClose(id));
  };
  const closeRef = useRef(handleClose);
  useEffect(() => { closeRef.current = handleClose; });

  // Progress bar (linear: it is a clock) and auto-close.
  useEffect(() => {
    const bar = progressRef.current;
    const progress = bar ? animate(bar, { scaleX: [1, 0] }, { duration: duration / 1000, ease: "linear" }) : null;
    const timer = setTimeout(() => closeRef.current(), duration);
    return () => { clearTimeout(timer); progress?.stop(); };
  }, [duration]);

  const config = {
    success: {
      icon: CheckCircle2,
      iconColor: "text-c-teal",
      leftBorder: "border-c-teal-border",
      progress: "bg-c-teal",
    },
    error: {
      icon: AlertCircle,
      iconColor: "text-c-red",
      leftBorder: "border-c-red-border",
      progress: "bg-c-red",
    },
    warning: {
      icon: AlertTriangle,
      iconColor: "text-c-amber",
      leftBorder: "border-c-amber-border",
      progress: "bg-c-amber",
    },
    info: {
      icon: Info,
      iconColor: "text-c-blue",
      leftBorder: "border-c-blue-border",
      progress: "bg-c-blue",
    },
  };

  const { icon: Icon, iconColor, leftBorder, progress } = config[type];

  return (
    <div
      ref={toastRef}
      className={`pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-panel border bg-c-surface shadow-card ${leftBorder}`}
    >
      <div className="p-[12px]">
        <div className="flex items-start gap-[10px]">
          <div className={`flex h-[28px] w-[28px] shrink-0 items-center justify-center ${iconColor}`}>
            <Icon className="h-[16px] w-[16px]" />
          </div>

          <div className="flex-1">
            <h4 className="text-[12px] font-medium text-c-text">
              {title}
            </h4>
            {message && (
              <p className="mt-[2px] text-[11px] text-c-muted">
                {message}
              </p>
            )}
          </div>

          {action && (
            <button
              type="button"
              onClick={() => { action.onClick(); handleClose(); }}
              className="shrink-0 self-center rounded-btn border border-c-border px-2.5 py-1 text-[11px] font-medium text-c-text transition-colors hover:bg-c-surface-2"
            >
              {action.label}
            </button>
          )}

          <button
            onClick={handleClose}
            aria-label="Cerrar aviso"
            className="shrink-0 rounded-btn p-[3px] text-c-muted transition-colors hover:text-c-text"
          >
            <X className="h-[13px] w-[13px]" />
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-[2px] w-full bg-c-surface-2">
        <div
          ref={progressRef}
          className={`h-full ${progress}`}
        />
      </div>
    </div>
  );
}

/**
 * Toast container — fixed-position stack in the bottom-right corner.
 * Renders children (toast notifications) with gap and padding.
 */
export function ToastContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed bottom-0 right-0 z-50 flex flex-col gap-3 p-4 sm:p-6">
      {children}
    </div>
  );
}
