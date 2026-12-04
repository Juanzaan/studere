"use client";

import React, { useEffect, useLayoutEffect } from "react";
import { animate, stagger, type DOMKeyframesDefinition } from "motion";

// ─── Shared animation config ───────────────────────────────────────────────
// One curve app-wide: a strong ease-out. Durations in seconds (Motion's unit).
export const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
export const EASE_IN_OUT: [number, number, number, number] = [0.77, 0, 0.175, 1];

export const ANIMATION_CONFIG = {
  duration: { fast: 0.15, normal: 0.2, slow: 0.25 },
  ease: { out: EASE_OUT, inOut: EASE_IN_OUT },
} as const;

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

// ─── prefers-reduced-motion SSOT ───────────────────────────────────────────
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Targets = Element | Element[] | NodeListOf<Element>;

function list(targets: Targets): HTMLElement[] {
  if (targets instanceof Element) return [targets as HTMLElement];
  return Array.from(targets) as HTMLElement[];
}

/**
 * Animate from a starting state to the element's resting style. The start is
 * written synchronously first, so the element never shows a frame in its
 * final place before the animation picks it up.
 */
export function enter(
  targets: Targets,
  from: { opacity?: number; y?: number; x?: number; scale?: number },
  options: { duration?: number; delay?: number | ReturnType<typeof stagger> } = {},
) {
  const els = list(targets);
  if (!els.length) return;
  for (const el of els) {
    if (from.opacity !== undefined) el.style.opacity = String(from.opacity);
    const t = [
      from.x ? `translateX(${from.x}px)` : "",
      from.y ? `translateY(${from.y}px)` : "",
      from.scale !== undefined ? `scale(${from.scale})` : "",
    ].join(" ").trim();
    if (t) el.style.transform = t;
  }
  const keyframes: DOMKeyframesDefinition = {};
  if (from.opacity !== undefined) keyframes.opacity = [from.opacity, 1];
  if (from.y) keyframes.y = [from.y, 0];
  if (from.x) keyframes.x = [from.x, 0];
  if (from.scale !== undefined) keyframes.scale = [from.scale, 1];
  return animate(els, keyframes, {
    duration: options.duration ?? ANIMATION_CONFIG.duration.normal,
    delay: options.delay ?? 0,
    ease: EASE_OUT,
  });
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
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const pick = (role: string) => root.querySelectorAll(`[data-enter="${role}"]`);

    if (prefersReducedMotion()) {
      const all = root.querySelectorAll("[data-enter]");
      const a = enter(all, { opacity: 0 }, { duration: 0.15 });
      return () => a?.stop();
    }

    const runs = [
      enter(pick("lead"), { opacity: 0, y: 8 }, { duration: 0.22 }),
      enter(pick("support"), { opacity: 0, y: 4 }, { duration: 0.2, delay: 0.04 }),
      enter(pick("content"), { opacity: 0 }, { duration: 0.2, delay: 0.06 }),
    ];
    return () => runs.forEach((r) => r?.complete());
  }, []);
}

/**
 * Short fade + rise for the children matched by `selector`, with a small
 * stagger capped so the group settles within ~400ms. For rare surfaces only
 * (empty states), never for lists the user opens many times a day.
 */
export function useFadeInStagger(
  containerRef: React.RefObject<Element | null>,
  selector: string,
  options: { y?: number; delay?: number } = {},
) {
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    const elements = containerRef.current?.querySelectorAll(selector);
    if (!elements?.length) return;
    const each = Math.min(0.04, 0.15 / Math.max(elements.length - 1, 1));
    const a = enter(elements, { opacity: 0, y: Math.min(options.y ?? 8, 8) }, {
      duration: 0.25,
      delay: stagger(each, { startDelay: Math.min(options.delay ?? 0, 0.1) }),
    });
    return () => a?.complete();
  }, []);
}

/** Fade in from a slightly smaller size: badges, dialogs, small cards. */
export function useScaleBounce(
  ref: React.RefObject<Element | null>,
  options: { fromScale?: number; duration?: number; delay?: number } = {},
) {
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !ref.current) return;
    const a = enter(ref.current, { opacity: 0, scale: Math.max(options.fromScale ?? 0.96, 0.9) }, {
      duration: Math.min(options.duration ?? 0.2, 0.3),
      delay: options.delay ?? 0,
    });
    return () => a?.complete();
  }, []);
}

/** Slide in from a side: toasts and panels. Short travel, 200ms. */
export function useSlideIn(
  ref: React.RefObject<Element | null>,
  direction: "right" | "left" | "up" | "down" = "right",
  options: { distance?: number; duration?: number } = {},
) {
  useIsoLayoutEffect(() => {
    if (!ref.current) return;
    if (prefersReducedMotion()) {
      const a = enter(ref.current, { opacity: 0 }, { duration: 0.15 });
      return () => a?.complete();
    }
    const dist = options.distance ?? 24;
    const sign = direction === "right" || direction === "down" ? dist : -dist;
    const from = direction === "right" || direction === "left" ? { x: sign } : { y: sign };
    const a = enter(ref.current, { opacity: 0, ...from }, { duration: options.duration ?? ANIMATION_CONFIG.duration.normal });
    return () => a?.complete();
  }, []);
}
