"use client";

import React, { useEffect, useState } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

// ─── Shared animation config ───────────────────────────────────────────────
// All animations across the app use these defaults for consistency.
export const ANIMATION_CONFIG = {
  duration: { fast: 0.2, normal: 0.35, slow: 0.5, stagger: 0.06 },
  ease: {
    out: "cubic-bezier(0.23, 1, 0.32, 1)",
    inOut: "power2.inOut",
    /** Kept as a name for existing callers; the app is crisp, so it no longer overshoots. */
    bounce: "cubic-bezier(0.23, 1, 0.32, 1)",
    smooth: "cubic-bezier(0.23, 1, 0.32, 1)",
    inOutStrong: "cubic-bezier(0.77, 0, 0.175, 1)",
  },
  distance: { y: 16, x: 12, slide: 400 },
  /** On narrow viewports (<768px) distances and durations are reduced */
  mobile: {
    distance: { y: 8, x: 6, slide: 100 },
    duration: { fast: 0.15, normal: 0.25, slow: 0.35, stagger: 0.04 },
  },
} as const;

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

/** Resolve a config value — if mobile and a mobile override exists, use it. */
function cfg<T>(mobile: boolean, normal: T, mobileVal: T): T {
  return mobile ? mobileVal : normal;
}

// ─── prefers-reduced-motion SSOT ───────────────────────────────────────────
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// ─── Hooks ─────────────────────────────────────────────────────────────────

/**
 * The one page entrance of the app shell. Children of `rootRef` mark their
 * role with `data-enter`:
 *
 * - `lead`    the page title: 0ms, 220ms, fade + 8px rise
 * - `support` description and header actions: 40ms, 200ms, fade + 4px rise
 * - `content` the page body as one block: 60ms, 200ms, fade only
 *
 * Rows, cards and filters inside a block never get their own entrance: the
 * block carries them (one entrance per container, no stagger on lists the
 * user opens many times a day). The group settles by ~260ms. With reduced
 * motion everything fades in together, without movement.
 */
export function usePageEntrance(rootRef: React.RefObject<Element | null>) {
  useGSAP(() => {
    const root = rootRef.current;
    if (!root) return;
    const pick = (role: string) => root.querySelectorAll(`[data-enter="${role}"]`);
    const ease = ANIMATION_CONFIG.ease.out;

    if (prefersReducedMotion()) {
      const all = root.querySelectorAll("[data-enter]");
      if (all.length) gsap.fromTo(all, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.15, ease: "none" });
      return;
    }

    const lead = pick("lead");
    const support = pick("support");
    const content = pick("content");
    if (lead.length) gsap.fromTo(lead, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.22, ease });
    if (support.length) gsap.fromTo(support, { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.2, delay: 0.04, ease });
    if (content.length) gsap.fromTo(content, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, delay: 0.06, ease });
  }, { scope: rootRef });
}

/**
 * Staggered fade-in + slide-up for child elements selected by `selector`.
 * Respects prefers-reduced-motion (no animation) and mobile breakpoints.
 */
export function useFadeInStagger(
  containerRef: React.RefObject<Element | null>,
  selector: string,
  options: {
    y?: number;
    duration?: number;
    stagger?: number;
    delay?: number;
    /** Starting scale (1 = no scale). E.g. 0.96 gives a subtle "zoom in" feel. */
    scale?: number;
    /** GSAP easing string. Defaults to "power2.out". Use "smooth" for the custom cubic-bezier. */
    ease?: string;
  } = {},
) {
  const isMobile = useIsMobile();

  useGSAP(() => {
    if (prefersReducedMotion()) return;
    const elements = containerRef.current?.querySelectorAll(selector);
    if (!elements?.length) return;

    // Page entrances run on every navigation, so callers' values are capped:
    // short travel, no scale, at most 250ms each and the whole group settled
    // within ~400ms. Larger numbers made every page feel slow to load.
    const y = Math.min(options.y ?? cfg(isMobile, ANIMATION_CONFIG.distance.y, ANIMATION_CONFIG.mobile.distance.y), 8);
    const stagger = Math.min(options.stagger ?? ANIMATION_CONFIG.duration.stagger, 0.04, 0.15 / Math.max(elements.length - 1, 1));
    gsap.fromTo(
      elements,
      { autoAlpha: 0, y },
      {
        autoAlpha: 1,
        y: 0,
        duration: Math.min(options.duration ?? 0.25, 0.25),
        stagger,
        delay: Math.min(options.delay ?? 0, 0.1),
        ease: ANIMATION_CONFIG.ease[options.ease as keyof typeof ANIMATION_CONFIG.ease] ?? options.ease ?? ANIMATION_CONFIG.ease.out,
      },
    );
  }, { scope: containerRef });
}

/**
 * Scale bounce entrance — great for badges, stat numbers, buttons.
 */
export function useScaleBounce(
  ref: React.RefObject<Element | null>,
  options: { fromScale?: number; duration?: number; delay?: number } = {},
) {
  const isMobile = useIsMobile();

  useGSAP(() => {
    if (prefersReducedMotion() || !ref.current) return;
    gsap.fromTo(
      ref.current,
      { scale: Math.max(options.fromScale ?? 0.96, 0.9), autoAlpha: 0 },
      {
        scale: 1,
        autoAlpha: 1,
        duration: Math.min(options.duration ?? 0.2, 0.3),
        delay: options.delay ?? 0,
        ease: ANIMATION_CONFIG.ease.out,
      },
    );
  }, { scope: ref });
}

/**
 * Continuous pulse loop — use sparingly (recording indicator, loading dots).
 */
export function usePulseLoop(
  ref: React.RefObject<Element | null>,
  options: { scale?: number; opacity?: number; duration?: number } = {},
) {
  useGSAP(() => {
    if (prefersReducedMotion() || !ref.current) return;
    const props: gsap.TweenVars = {
      duration: options.duration ?? 1.5,
      repeat: -1,
      yoyo: true,
      ease: "sine.inOut",
    };
    if (options.scale) props.scale = options.scale;
    if (options.opacity !== undefined) props.opacity = options.opacity;
    gsap.to(ref.current, props);
  }, { scope: ref });
}

/**
 * Slide in from a direction — for panels, modals, toasts.
 * On mobile the slide distance is reduced.
 */
export function useSlideIn(
  ref: React.RefObject<Element | null>,
  direction: "right" | "left" | "up" | "down" = "right",
  options: { distance?: number; duration?: number } = {},
) {
  const isMobile = useIsMobile();

  useGSAP(() => {
    if (prefersReducedMotion() || !ref.current) return;
    const dist = options.distance ?? cfg(isMobile, ANIMATION_CONFIG.distance.slide, ANIMATION_CONFIG.mobile.distance.slide);
    const axis = direction === "right" || direction === "left" ? "x" : "y";
    const sign = direction === "right" || direction === "down" ? dist : -dist;
    gsap.fromTo(
      ref.current,
      { [axis]: sign, autoAlpha: 0, scale: 0.95 },
      {
        [axis]: 0,
        autoAlpha: 1,
        scale: 1,
        duration: options.duration ?? cfg(isMobile, ANIMATION_CONFIG.duration.normal, ANIMATION_CONFIG.mobile.duration.normal),
        ease: ANIMATION_CONFIG.ease.bounce,
      },
    );
  }, { scope: ref });
}

// ─── New: Entrance stagger (list/item groups) ──────────────────────────────

/**
 * Staggered entrance with slide-up for a list of refs or container children.
 * Unlike `useFadeInStagger` (querySelector-based), this one takes an array of
 * refs — useful when items are virtualised or dynamically generated.
 */
export function useStaggeredList(
  itemsRefs: React.RefObject<Element | null>[],
  options: {
    y?: number;
    duration?: number;
    stagger?: number;
    delay?: number;
  } = {},
) {
  const isMobile = useIsMobile();

  useGSAP(() => {
    if (prefersReducedMotion()) return;
    const valid = itemsRefs.map((r) => r.current).filter(Boolean);
    if (!valid.length) return;

    const y = options.y ?? cfg(isMobile, ANIMATION_CONFIG.distance.y, ANIMATION_CONFIG.mobile.distance.y);
    gsap.fromTo(
      valid,
      { autoAlpha: 0, y },
      {
        autoAlpha: 1,
        y: 0,
        duration: options.duration ?? cfg(isMobile, ANIMATION_CONFIG.duration.normal, ANIMATION_CONFIG.mobile.duration.normal),
        stagger: options.stagger ?? cfg(isMobile, ANIMATION_CONFIG.duration.stagger, ANIMATION_CONFIG.mobile.duration.stagger),
        delay: options.delay ?? 0,
        ease: ANIMATION_CONFIG.ease.out,
      },
    );
  });
}

// ─── Utility: animate panel switch ─────────────────────────────────────────

/**
 * Smooth panel transition: quickly fade-out the old panel, then fade-in the new.
 * Returns a promise that resolves when the entrance completes.
 */
export function animatePanelSwitch(
  container: Element,
  options?: { exitDuration?: number; enterDuration?: number },
): Promise<void> {
  if (prefersReducedMotion()) return Promise.resolve();

  return new Promise((resolve) => {
    const children = Array.from(container.children) as HTMLElement[];
    const tl = gsap.timeline({
      onComplete: () => resolve(),
    });

    tl.to(children, {
      autoAlpha: 0,
      y: -8,
      duration: options?.exitDuration ?? 0.15,
      ease: "power2.in",
      stagger: { each: 0.02, from: "end" },
    });

    tl.set(children, { y: 12, clearProps: "y" }, "+=0.05");

    tl.to(children, {
      autoAlpha: 1,
      y: 0,
      duration: options?.enterDuration ?? 0.3,
      ease: ANIMATION_CONFIG.ease.smooth,
      stagger: { each: 0.04, from: "start" },
    });
  });
}
