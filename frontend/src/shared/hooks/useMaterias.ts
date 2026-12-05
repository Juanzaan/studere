"use client";

import { useEffect, useState } from "react";
import { getMaterias, MATERIAS_UPDATED_EVENT } from "@/lib/materias";
import { SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import type { Materia } from "@/lib/materia-types";

/**
 * Every materia (see `lib/materias.ts`), stored and virtual, kept in sync with
 * {@link MATERIAS_UPDATED_EVENT} and with {@link SESSIONS_UPDATED_EVENT}:
 * virtual materias come from the classes, so a class edit can add or remove one.
 *
 * Returns `null` until the first read, like `useStoredSessions`: the server
 * and the first client render cannot see the browser's storage.
 */
export function useMaterias(): Materia[] | null {
  const [materias, setMaterias] = useState<Materia[] | null>(null);

  useEffect(() => {
    const sync = () => setMaterias(getMaterias());
    sync();
    window.addEventListener(MATERIAS_UPDATED_EVENT, sync);
    window.addEventListener(SESSIONS_UPDATED_EVENT, sync);
    return () => {
      window.removeEventListener(MATERIAS_UPDATED_EVENT, sync);
      window.removeEventListener(SESSIONS_UPDATED_EVENT, sync);
    };
  }, []);

  return materias;
}
