"use client";

import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import { hydrateStorage } from "@/lib/storage-hydrate";
import { hydratedUserId, resetStorage } from "@/lib/storage-cache";

/** How long to wait for Clerk before saying the account could not load. */
const CLERK_TIMEOUT_MS = 10_000;

/**
 * Layout effect in the browser (runs before paint, so an account switch
 * never paints the previous account's data), plain effect on the server.
 */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** What shows while the account's classes load (same look as the session page's loading state). */
function StorageLoading() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="rounded-panel border border-c-border bg-c-surface px-6 py-5" role="status">
        <div className="flex items-center gap-3">
          <Loader2 className="h-4 w-4 animate-spin text-c-violet" aria-hidden="true" />
          <p className="text-sm text-c-muted">Cargando tus clases...</p>
        </div>
      </div>
    </div>
  );
}

/** Clerk never answered (blocked script, very slow network). No unscoped fallback: data is per account. */
function AccountUnavailable() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="max-w-sm rounded-panel border border-c-border bg-c-surface px-6 py-5 text-center" role="alert">
        <p className="text-sm font-semibold text-c-text">No pudimos cargar tu cuenta</p>
        <p className="mt-2 text-[12px] leading-relaxed text-c-muted">
          Puede ser la conexión o un bloqueador de contenido. Tus clases siguen guardadas en este navegador.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex items-center rounded-btn bg-c-blue px-3 py-2 text-[12px] font-medium text-c-on-blue transition-opacity hover:opacity-90"
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}

/**
 * Renders its children once the signed-in user's storage is ready: loads the
 * account's IndexedDB data (migrating this browser's older localStorage data
 * on the first visit) or settles on localStorage when IndexedDB is missing.
 * Signed-out visitors get the children straight away (localStorage mode).
 */
export function StorageGate({ children }: { children: ReactNode }) {
  const { isLoaded, user } = useUser();
  const userId = user?.id ?? null;
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const [clerkTimedOut, setClerkTimedOut] = useState(false);

  useEffect(() => {
    if (isLoaded) return;
    const timer = setTimeout(() => setClerkTimedOut(true), CLERK_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isLoaded]);

  // Signed out (the page keeps module state on a soft navigation): drop the
  // previous account's cache so nothing outside the gate keeps showing it,
  // and forget which account was ready so signing back in waits again.
  useIsomorphicLayoutEffect(() => {
    if (!isLoaded || userId) return;
    setReadyFor(null);
    if (hydratedUserId() !== null) resetStorage();
  }, [isLoaded, userId]);

  // Hydration starts (and clears the previous account's cache) before paint.
  useIsomorphicLayoutEffect(() => {
    if (!userId) return;
    let cancelled = false;
    hydrateStorage(userId)
      .catch((error) => console.error("[Storage] Hydration failed", error))
      .finally(() => {
        if (!cancelled) setReadyFor(userId);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!isLoaded) return clerkTimedOut ? <AccountUnavailable /> : <StorageLoading />;
  if (!userId) return <>{children}</>;
  if (readyFor !== userId) return <StorageLoading />;
  return <>{children}</>;
}
