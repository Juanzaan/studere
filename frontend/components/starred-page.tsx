"use client";

import { useRef } from "react";
import { patchSession } from "@/lib/storage";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";
import { useFadeInStagger } from "@/src/shared/hooks/useAnimations";
import { SessionRecordsTable } from "@/components/session-records-table";
import { PageHeader } from "@/src/shared/components/PageHeader";

/**
 * Starred sessions page — quick access to all favorited sessions.
 *
 * Filters sessions where `starred === true`. Syncs reactively via
 * {@link SESSIONS_UPDATED_EVENT}. Shows a contextual empty state
 * with instructions when no sessions are starred.
 */
export function StarredPage() {
  const headerRef = useRef<HTMLDivElement>(null);
  const [stored, reloadSessions] = useStoredSessions();
  const sessions = stored ?? [];

  useFadeInStagger(headerRef, ".starred-header", { y: 16, stagger: 0.06, duration: 0.5, scale: 0.96, ease: "smooth" });
  const starred = sessions.filter((session) => session.starred);

  function toggleStar(sessionId: string) {
    const current = sessions.find((session) => session.id === sessionId);
    if (!current) return;
    patchSession(sessionId, { starred: !current.starred });
    reloadSessions();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        ref={headerRef}
        itemClassName="starred-header"
        title="Sesiones destacadas"
        description="Acceso rápido a las sesiones que marcaste como importantes."
      />
      <SessionRecordsTable
        sessions={stored === null ? null : starred}
        emptyTitle="Sin sesiones destacadas"
        emptyDescription="Marcá una sesión con la estrella desde Inicio, Biblioteca o el editor."
        onToggleStar={toggleStar}
      />
    </div>
  );
}
