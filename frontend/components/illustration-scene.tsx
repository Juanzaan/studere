"use client";

import { useRef, useEffect, useLayoutEffect, ReactNode, useState } from "react";
import { animate, stagger as staggerDelay } from "motion";
import { EASE_OUT, enter } from "@/src/shared/hooks/useAnimations";
import {
  PlaceholderStudy,
  PlaceholderEmptyState,
  PlaceholderCelebration,
} from "@/lib/illustrations/placeholders";


// ─── Types ─────────────────────────────────────────────────────────────────

type PlaceholderKey = "placeholder-study" | "placeholder-empty" | "placeholder-celebration";

export interface IllustrationAnimationOptions {
  /** Delay before the entrance animation starts (seconds) */
  delay?: number;
  /** Stagger gap between each layer (seconds) */
  stagger?: number;
  /** Duration of each layer's entrance (seconds) */
  duration?: number;
  /** Which layer IDs should draw themselves in (stroked paths only) */
  drawLayers?: string[];
  /** Layers to skip from the initial stagger entrance (e.g. background) */
  skipEntrance?: string[];
}

export interface IllustrationSceneProps {
  /** A React SVG element, or a built-in placeholder key */
  src?: ReactNode | PlaceholderKey;
  /** Per-layer animation configuration */
  animation?: IllustrationAnimationOptions;
  /** Optional className for the svg wrapper */
  className?: string;
  /** Aspect ratio: width/height. Default 200/180 ≈ 1.11 */
  aspectRatio?: number;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) => setMobile(e.matches);
    handler(mq);
    mq.addEventListener("change", handler as EventListener);
    return () => mq.removeEventListener("change", handler as EventListener);
  }, []);
  return mobile;
}

/**
 * Resolve built-in placeholder component by key.
 */
function resolvePlaceholder(key: PlaceholderKey): ReactNode {
  switch (key) {
    case "placeholder-study":
      return <PlaceholderStudy />;
    case "placeholder-empty":
      return <PlaceholderEmptyState />;
    case "placeholder-celebration":
      return <PlaceholderCelebration />;
  }
}

const BASE_VIEWBOX_W = 200;
const BASE_VIEWBOX_H = 180;

// ─── Component ─────────────────────────────────────────────────────────────

export function IllustrationScene({
  src = "placeholder-study",
  animation = {},
  className = "",
  aspectRatio = BASE_VIEWBOX_W / BASE_VIEWBOX_H,
}: IllustrationSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const isMobile = useIsMobile();

  // Resolve what to render
  const illustration: ReactNode =
    typeof src === "string" && src in PLACEHOLDER_KEY_MAP
      ? resolvePlaceholder(src as PlaceholderKey)
      : src;

  // ─── Entrance stagger + draw-in (once; no endless loops) ────────────────
  useLayoutEffect(() => {
    if (prefersReducedMotion() || !svgRef.current) return;

    const svg = svgRef.current;
    const layers = Array.from(svg.querySelectorAll<SVGGElement>("[data-layer-name]"));
    if (!layers.length) return;

    const {
      delay = 0,
      stagger = isMobile ? 0.04 : 0.05,
      duration = isMobile ? 0.25 : 0.3,
      drawLayers = [],
      skipEntrance = [],
    } = animation;

    const entranceLayers = layers.filter(
      (el) => !skipEntrance.includes(el.getAttribute("data-layer-name") || ""),
    );
    const runs = [
      enter(entranceLayers, { opacity: 0, y: isMobile ? 6 : 8 }, { duration, delay: staggerDelay(stagger, { startDelay: delay }) }),
    ];

    // Stroked paths draw themselves in, once.
    drawLayers.forEach((layerName) => {
      const group = svg.querySelector<SVGGElement>(`[data-layer-name="${layerName}"]`);
      const paths = group?.querySelectorAll("path, line, circle, rect");
      if (!group || !paths?.length) return;
      runs.push(
        animate(Array.from(paths), { pathLength: [0, 1] }, {
          duration: duration * 1.5,
          delay: delay + layers.indexOf(group) * stagger + 0.1,
          ease: EASE_OUT,
        }),
      );
    });
    return () => runs.forEach((r) => r?.complete());
  }, []);

  return (
    <div
      ref={containerRef}
      className={`illustration-scene overflow-hidden ${className}`}
      style={{ aspectRatio: `${aspectRatio}` }}
      role="img"
      aria-label="Ilustración decorativa"
    >
      <div ref={svgRef as any} className="h-full w-full">
        {illustration}
      </div>
    </div>
  );
}

// Quick lookup for type narrowing
const PLACEHOLDER_KEY_MAP: Record<string, boolean> = {
  "placeholder-study": true,
  "placeholder-empty": true,
  "placeholder-celebration": true,
};

// ─── Imperative API (for re-triggering) ────────────────────────────────────

/**
 * Manually re-trigger the entrance animation on an IllustrationScene.
 * Useful when the illustration enters the viewport later (e.g. scroll-triggered).
 */
export function animateIllustrationIn(
  container: HTMLElement,
  options?: {
    stagger?: number;
    duration?: number;
    delay?: number;
  },
) {
  if (prefersReducedMotion()) return;

  const layers = Array.from(
    container.querySelectorAll<SVGGElement>("[data-layer-name]"),
  ).filter(
    (el) =>
      !["bg-circle", "bg", "glow", "rings"].includes(
        el.getAttribute("data-layer-name") || "",
      ),
  );

  if (!layers.length) return;

  enter(layers, { opacity: 0, y: 8 }, {
    duration: options?.duration ?? 0.3,
    delay: staggerDelay(options?.stagger ?? 0.05, { startDelay: options?.delay ?? 0 }),
  });
}
