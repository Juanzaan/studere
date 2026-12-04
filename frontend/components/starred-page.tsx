"use client";

import { useRef } from "react";
import { patchSession } from "@/lib/storage";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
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
  const rootRef = useRef<HTMLDivElement>(null);
  const [stored, reloadSessions] = useStoredSessions();
  const sessions = stored ?? [];

  usePageEntrance(rootRef);
  const starred = sessions.filter((session) => session.starred);

  function toggleStar(sessionId: string) {
    const current = sessions.find((session) => session.id === sessionId);
    if (!current) return;
    patchSession(sessionId, { starred: !current.starred });
    reloadSessions();
  }

  return (
    <div ref={rootRef} className="space-y-4">
      <PageHeader
        title="Sesiones destacadas"
        description="Acceso rápido a las sesiones que marcaste como importantes."
      />
      <div data-enter="content">
      <SessionRecordsTable
        sessions={stored === null ? null : starred}
        emptyTitle="Sin sesiones destacadas"
        emptyDescription="Marcá una sesión con la estrella desde Inicio, Biblioteca o el editor."
        onToggleStar={toggleStar}
      />
      </div>
    </div>
  );
}
