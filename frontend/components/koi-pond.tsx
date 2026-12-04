"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { POND_VARIANTS, pondVariantFor, type PondVariant } from "@/lib/koi/pond-config";
import { applyMotionPaused, prefersReducedMotion, readMotionPaused } from "@/lib/koi/motion-pref";
import type { PondHandle } from "@/lib/koi/pond-engine";
import { MotionToggle } from "@/components/motion-toggle";

const WIDE = "(min-width: 700px)";
const isWide = () => window.matchMedia?.(WIDE).matches ?? true;
function subscribeWide(onChange: () => void) {
  const mq = window.matchMedia?.(WIDE);
  mq?.addEventListener?.("change", onChange);
  return () => mq?.removeEventListener?.("change", onChange);
}

interface KoiPondProps {
  /** Id of the element whose box is the pond (the app's <main>); omit for the whole viewport. */
  regionId?: string;
  /** Force one variant (by id in POND_VARIANTS) instead of choosing by route. */
  variantId?: keyof typeof POND_VARIANTS;
  /** Always-dark pages use the night palettes. */
  dark?: boolean;
  /** Show the floating "Pausar animaciones" pill (pages without the app shell). */
  floatingToggle?: boolean;
}

/**
 * The koi pond for app pages (see `lib/koi`). One fixed canvas that never
 * takes clicks, over `regionId`'s box. The engine loads after the first paint,
 * so it costs nothing on the critical path; with reduced motion it never loads.
 */
export function KoiPond({ regionId, variantId, dark = false, floatingToggle = false }: KoiPondProps) {
  const pathname = usePathname() ?? "";
  const variant: PondVariant | null = variantId ? POND_VARIANTS[variantId] : pondVariantFor(pathname);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<PondHandle | null>(null);
  const variantRef = useRef(variant);
  const wide = useSyncExternalStore(subscribeWide, isWide, () => true);
  const hasFish = !!variant && (wide ? variant.desktop : variant.phone) > 0;

  const count = variant ? Math.max(variant.desktop, variant.phone) : 0;

  useEffect(() => {
    variantRef.current = variant;
    if (variant) handleRef.current?.setVariant(variant);
  }, [variant]);

  useEffect(() => {
    // The landing may have left the switch off: carry it over to <html>.
    applyMotionPaused(readMotionPaused());
    if (!count || prefersReducedMotion()) return;
    let cancelled = false;
    let idle = 0;
    const begin = () => {
      import("@/lib/koi/pond-engine").then(({ createPond }) => {
        const canvas = canvasRef.current;
        const v = variantRef.current;
        if (cancelled || !canvas || !v) return;
        const region = regionId ? document.getElementById(regionId) : null;
        if (regionId && !region) return;
        handleRef.current = createPond(canvas, { region, clipRoot: region ?? document.body, variant: v, forceDark: dark });
      });
    };
    // After first paint and when the main thread is free.
    const hasIdle = "requestIdleCallback" in window;
    if (hasIdle) idle = window.requestIdleCallback(begin, { timeout: 1500 });
    else idle = window.setTimeout(begin, 600);
    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(idle);
      else clearTimeout(idle);
      handleRef.current?.destroy();
      handleRef.current = null;
    };
    // Mount once per region; variant changes go through setVariant below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionId, dark, count > 0]);


  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-pond-ignore
        data-koi-pond={variant?.id ?? "none"}
        className="pointer-events-none fixed left-0 top-0 z-10 h-0 w-0 motion-reduce:hidden"
        style={variant && hasFish ? undefined : { display: "none" }}
      />
      {floatingToggle && hasFish && <MotionToggle variant="floating" dark={dark} />}
    </>
  );
}
