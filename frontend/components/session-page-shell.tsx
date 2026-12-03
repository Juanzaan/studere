"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { getSessionById, SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import { StudySession } from "@/lib/types";
import { SessionDetail } from "@/components/session-detail";

/**
 * Session detail page shell — handles loading, not-found, and ready states.
 *
 * Renders:
 * - A loading spinner while the session is being fetched
 * - A "Sesión no encontrada" view with navigation back to dashboard if session is null
 * - The full {@link SessionDetail} component when the session is loaded
 *
 * @param {Object} props
 * @param {string} props.sessionId - ID of the session to load
 */
export function SessionPageShell({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<StudySession | null | undefined>(undefined);

  useEffect(() => {
    function load() {
      setSession(getSessionById(sessionId));
    }
    load();
    // Stay in sync when another tab edits/deletes this session
    window.addEventListener(SESSIONS_UPDATED_EVENT, load);
    return () => window.removeEventListener(SESSIONS_UPDATED_EVENT, load);
  }, [sessionId]);

  if (session === undefined) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="rounded-panel border border-c-border bg-c-surface px-6 py-5">
          <div className="flex items-center gap-3">
            <Loader2 className="h-4 w-4 animate-spin text-c-violet" />
            <p className="text-sm text-c-muted">Cargando sesión...</p>
          </div>
        </div>
      </div>
    );
  }

  if (session === null) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-6">
        <div className="max-w-sm rounded-panel border border-c-border bg-c-surface p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-card bg-c-amber-soft text-c-amber">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="mt-5 font-serif text-[22px] font-medium text-c-text">Sesión no encontrada</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-c-muted">
            Puede haber sido eliminada o creada en otro navegador.
          </p>
          <Link href="/dashboard" className="mt-6 inline-flex rounded-btn bg-c-blue px-4 py-2.5 text-[13px] font-medium text-c-on-blue transition hover:opacity-90">
            Volver al dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <SessionDetail session={session} />;
}
