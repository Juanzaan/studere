"use client";

import { useEffect, useState } from "react";
import { getSessions, SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import type { StudySession } from "@/lib/types";

/**
 * Sessions from localStorage, kept in sync with {@link SESSIONS_UPDATED_EVENT}.
 *
 * Returns `null` until the first read. The server and the first client render
 * cannot see localStorage, so callers must not treat that first pass as "no
 * sessions": showing the empty state and then swapping in the list made every
 * page jump on load. Render a placeholder the size of the content instead.
 */
export function useStoredSessions(): [StudySession[] | null, () => void] {
  const [sessions, setSessions] = useState<StudySession[] | null>(null);

  useEffect(() => {
    const sync = () => setSessions(getSessions());
    sync();
    window.addEventListener(SESSIONS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(SESSIONS_UPDATED_EVENT, sync);
  }, []);

  return [sessions, () => setSessions(getSessions())];
}
