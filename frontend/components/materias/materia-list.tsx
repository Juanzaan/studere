"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, Plus } from "lucide-react";
import { isCurrentSemester, semesterLabel, topicStatus } from "@/lib/materias";
import { localDayKey } from "@/lib/local-date";
import type { Materia } from "@/lib/materia-types";
import type { StudySession } from "@/lib/types";
import { useMaterias } from "@/src/shared/hooks/useMaterias";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { PageHeader } from "@/src/shared/components/PageHeader";
import { EmptyState } from "@/components/empty-state";
import { primaryButton } from "@/components/materias/dialog-shell";
import { materiaHref, NewMateriaDialog } from "@/components/materias/new-materia-dialog";

/**
 * `/materias`: this semester's materias as cards (classes and topics seen),
 * earlier ones folded by semester, and "Nueva materia".
 */
export function MateriaList() {
  const rootRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const materias = useMaterias();
  const [stored] = useStoredSessions();
  const [creating, setCreating] = useState(false);
  usePageEntrance(rootRef);

  const classesBy = useMemo(() => {
    const map = new Map<string, StudySession[]>();
    for (const s of stored ?? []) map.set(s.materiaId ?? "", [...(map.get(s.materiaId ?? "") ?? []), s]);
    return map;
  }, [stored]);

  const { current, past } = useMemo(() => {
    const now = new Date();
    const list = materias ?? [];
    const groups = new Map<string, Materia[]>();
    for (const m of list.filter((m) => !isCurrentSemester(m.semester, now))) {
      const key = semesterLabel(m.semester);
      groups.set(key, [...(groups.get(key) ?? []), m]);
    }
    const order = (m: Materia) => m.semester.year * 10 + ["verano", "1", "anual", "2"].indexOf(m.semester.period);
    return {
      current: list.filter((m) => isCurrentSemester(m.semester, now)),
      past: [...groups.entries()].sort((a, b) => order(b[1][0]) - order(a[1][0])),
    };
  }, [materias]);

  const loose = classesBy.get("")?.length ?? 0;
  const loading = materias === null || stored === null;

  return (
    <div ref={rootRef} className="space-y-5">
      <PageHeader
        title="Materias"
        description="Una carpeta por materia, con sus clases, su programa y su bibliografía."
        actions={
          <button type="button" onClick={() => setCreating(true)} className={primaryButton}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nueva materia
          </button>
        }
      />

      <div data-enter="content" className="space-y-6">
        {materias === null || stored === null ? (
          <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-[104px] rounded-panel border border-c-border bg-c-surface" />)}
          </div>
        ) : materias.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="Todavía no tenés materias"
            description="Creá una por materia que cursás: ahí van sus clases, semana por semana, con los temas del programa."
            action={{ label: "Crear una materia", onClick: () => setCreating(true) }}
          />
        ) : (
          <>
            {current.length > 0 && (
              <MateriaGroup title="Este semestre" materias={current} classesBy={classesBy} />
            )}
            {past.map(([label, list], i) =>
              current.length === 0 && i === 0 ? (
                <MateriaGroup key={label} title={label} materias={list} classesBy={classesBy} />
              ) : (
                <details key={label} className="group">
                  <summary className="tap flex cursor-pointer list-none items-center gap-2 rounded-btn text-[12px] font-semibold uppercase tracking-widest text-c-muted hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring">
                    <span aria-hidden="true" className="transition-transform group-open:rotate-90">›</span>
                    {label} · {list.length}
                  </summary>
                  <div className="mt-3">
                    <MateriaCards materias={list} classesBy={classesBy} />
                  </div>
                </details>
              ),
            )}
          </>
        )}
        {!loading && loose > 0 && (
          <p className="text-[12px] text-c-muted">
            {loose === 1 ? "1 clase sin materia" : `${loose} clases sin materia`}.{" "}
            <Link href="/library?agrupar=materia" className="tap inline-flex items-center font-medium text-c-text underline underline-offset-2">
              Verlas en la biblioteca
            </Link>
          </p>
        )}
      </div>

      {creating && (
        <NewMateriaDialog
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            router.push(materiaHref(id));
          }}
        />
      )}
    </div>
  );
}

function MateriaGroup({ title, materias, classesBy }: { title: string; materias: Materia[]; classesBy: Map<string, StudySession[]> }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-widest text-c-muted">{title}</h2>
      <MateriaCards materias={materias} classesBy={classesBy} />
    </section>
  );
}

function MateriaCards({ materias, classesBy }: { materias: Materia[]; classesBy: Map<string, StudySession[]> }) {
  const today = localDayKey(new Date());
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {materias.map((m) => {
        const classes = classesBy.get(m.id) ?? [];
        const seen = m.topics.length > 0 ? Object.values(topicStatus(m, classes, today)).filter((s) => s === "visto").length : 0;
        return (
          <li key={m.id}>
            <Link
              href={materiaHref(m.id)}
              className="flex h-full flex-col rounded-panel border border-c-border bg-c-surface p-4 transition-colors hover:bg-c-surface-2 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
            >
              <span className="truncate font-serif text-[18px] font-medium text-c-text" title={m.name}>{m.name}</span>
              <span className="mt-0.5 text-[11px] text-c-muted">{semesterLabel(m.semester)}</span>
              <span className="mt-3 text-[12px] text-c-text">
                {classes.length === 1 ? "1 clase" : `${classes.length} clases`}
                {m.topics.length > 0 ? ` · ${seen} de ${m.topics.length} temas vistos` : " · sin programa"}
              </span>
              {m.topics.length > 0 && (
                <span className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-c-surface-2" aria-hidden="true">
                  <span className="block h-full origin-left rounded-full bg-c-green" style={{ transform: `scaleX(${seen / m.topics.length})` }} />
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
