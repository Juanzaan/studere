"use client";

import { useRef } from "react";
import { LucideIcon } from "lucide-react";
import { useFadeInStagger, useScaleBounce } from "@/src/shared/hooks/useAnimations";

interface EmptyStateProps {
  /** Lucide icon component to display */
  icon: LucideIcon;
  /** Primary heading text */
  title: string;
  /** Explanatory description */
  description: string;
  /** Optional call-to-action button */
  action?: {
    label: string;
    onClick: () => void;
  };
}

/**
 * Empty state placeholder: icon, title, description and an optional CTA.
 * The text fades in and the icon settles on mount; nothing loops.
 */
export function EmptyState({ 
  icon: Icon, 
  title, 
  description, 
  action 
}: EmptyStateProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLDivElement>(null);

  useFadeInStagger(containerRef, '.anim-text', { y: 8, stagger: 0.05, duration: 0.25 });
  useScaleBounce(iconRef, { fromScale: 0.95, duration: 0.25 });

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-[400px] flex-col items-center justify-center rounded-panel border border-dashed border-c-border bg-c-surface p-12 text-center"
    >
      {/* Icon */}
      <div
        ref={iconRef}
        className="relative z-10 mb-[16px] flex h-14 w-14 items-center justify-center rounded-panel border border-c-border bg-c-surface-2 text-c-blue"
      >
        <Icon className="h-6 w-6" />
      </div>

      {/* Text */}
      <h3 className="anim-text relative z-10 mb-[6px] font-serif text-[20px] font-medium text-c-text">
        {title}
      </h3>
      <p className="anim-text relative z-10 mb-[20px] max-w-md text-[12px] text-c-muted">
        {description}
      </p>

      {/* Action button */}
      {action && (
        <button
          onClick={action.onClick}
          className="anim-text relative z-10 rounded-btn border border-c-blue-border bg-c-blue-soft px-[14px] py-[7px] text-[12px] font-medium text-c-blue transition-colors hover:bg-c-blue-soft"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
