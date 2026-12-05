"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import { hydrateStorage } from "@/lib/storage-hydrate";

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

  useEffect(() => {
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

  if (isLoaded && !userId) return <>{children}</>;
  if (!userId || readyFor !== userId) return <StorageLoading />;
  return <>{children}</>;
}
