"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, FileUp, Mic, PencilLine } from "lucide-react";
import { localDayKey, dateFromLocalKey } from "@/lib/local-date";
import {
  classWeek,
  deleteMateria,
  mergeMaterias,
  renameMateria,
  semesterLabel,
  setWeekNoClass,
  topicStatus,
} from "@/lib/materias";
import type { Materia, Topic, TopicStatus, Week } from "@/lib/materia-types";
import type { StudySession } from "@/lib/types";
import { useMaterias } from "@/src/shared/hooks/useMaterias";
import { useStoredSessions } from "@/src/shared/hooks/useStoredSessions";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { PageHeader } from "@/src/shared/components/PageHeader";
import { ActionMenu } from "@/components/materias/action-menu";
import { DialogActions, DialogShell, dangerButton, fieldClass, labelClass, primaryButton, secondaryButton } from "@/components/materias/dialog-shell";
import { MoveClassMenu, weekTitle } from "@/components/materias/move-class-menu";
import { ProgrammeEditor } from "@/components/materias/programme-editor";
import { ProgrammeImport } from "@/components/materias/programme-import";
import { materiaHref } from "@/components/materias/new-materia-dialog";

const STATUS: Record<TopicStatus, { label: string; className: string }> = {
  visto: { label: "Visto", className: "border-c-green-border bg-c-green-soft text-c-green" },
  "sin-clase": { label: "Sin clase", className: "border-c-amber-border bg-c-amber-soft text-c-amber" },
  proximo: { label: "Próximo", className: "border-c-violet-border bg-c-violet-soft text-c-violet" },
  pendiente: { label: "Pendiente", className: "border-c-border bg-c-surface-2 text-c-muted" },
};

const dayLabel = (key: string) => dateFromLocalKey(key).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
const classesLabel = (n: number) => `${n} ${n === 1 ? "clase" : "clases"}`;

type Dialog = "rename" | "merge" | "delete" | null;

/**
 * One materia: its weeks in order (topics with their status, the classes of
 * the week, a "No hubo clase" override), the classes outside the programme,
 * topics in no week and the bibliography. The header menu renames, merges
 * and deletes and loads a programme file ("Cargar programa", reviewed before
 * it is saved); "Editar programa" opens the hand editor.
 */
export function MateriaPage({ materiaId }: { materiaId: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const materias = useMaterias();
  const [stored] = useStoredSessions();
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  usePageEntrance(rootRef);

  const materia = materias?.find((m) => m.id === materiaId) ?? null;
  const classes = useMemo(() => (stored ?? []).filter((s) => s.materiaId === materiaId), [stored, materiaId]);
  const loading = materias === null || stored === null;

  // The content arrives after the first paint, so a #semana-N link cannot
  // scroll by itself: scroll once the weeks are on screen.
  const scrolled = useRef(false);
  useEffect(() => {
    if (loading || !materia || scrolled.current) return;
    scrolled.current = true;
    const hash = window.location.hash.slice(1);
    if (hash) document.getElementById(decodeURIComponent(hash))?.scrollIntoView({ block: "start" });
  }, [loading, materia]);

  if (loading) {
    return <div ref={rootRef} aria-busy="true" className="min-h-[60vh]" />;
  }
  if (!materia) {
    return (
      <div ref={rootRef} className="space-y-4">
        <PageHeader title="Materia no encontrada" description="Puede que la hayas eliminado o fusionado con otra." />
        <Link href="/materias" className={secondaryButton}>Ver tus materias</Link>
      </div>
    );
  }

  const hasProgramme = materia.weeks.length > 0 || materia.topics.length > 0;
  const status = topicStatus(materia, classes, localDayKey(new Date()));
  const seenCount = Object.values(status).filter((s) => s === "visto").length;

  const description = [
    semesterLabel(materia.semester),
    classesLabel(classes.length),
    materia.topics.length > 0 ? `${seenCount} de ${materia.topics.length} temas vistos` : null,
  ].filter(Boolean).join(" · ");

  return (
    <div ref={rootRef} className="space-y-5">
      <Link
        href="/materias"
        className="tap -mb-2 inline-flex items-center gap-1 rounded-btn text-[12px] text-c-muted transition-colors hover:text-c-text focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring"
      >
        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Materias
      </Link>
      <PageHeader
        title={materia.name}
        description={description}
        actions={
          <>
            <Link href={`/dashboard?nueva=1&materia=${encodeURIComponent(materia.id)}`} className={primaryButton}>
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              Grabar clase
            </Link>
            {hasProgramme && !editing && !importing && (
              <button type="button" onClick={() => setEditing(true)} className={secondaryButton}>
                <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                Editar programa
              </button>
            )}
            <ActionMenu
              label="Opciones de la materia"
              items={[
                {
                  label: "Cargar programa",
                  onSelect: () => {
                    setEditing(false);
                    setImporting(true);
                  },
                },
                { label: "Renombrar", onSelect: () => setDialog("rename") },
                { label: "Fusionar con…", onSelect: () => setDialog("merge") },
                { label: "Eliminar materia", onSelect: () => setDialog("delete"), danger: true },
              ]}
            />
          </>
        }
      />

      <div data-enter="content" className="space-y-5">
        {importing ? (
          <ProgrammeImport materia={materia} onDone={() => setImporting(false)} />
        ) : editing ? (
          <ProgrammeEditor materia={materia} onDone={() => setEditing(false)} />
        ) : (
          <>
            {!hasProgramme && <ProgrammeEmpty onImport={() => setImporting(true)} onManual={() => setEditing(true)} />}
            {hasProgramme && <Programme materia={materia} classes={classes} status={status} materias={materias ?? []} />}
            <OutsideProgramme materia={materia} classes={classes} materias={materias ?? []} />
            {materia.bibliography.length > 0 && (
              <section aria-labelledby="materia-bib" className="rounded-panel border border-c-border bg-c-surface p-4">
                <h2 id="materia-bib" className="font-serif text-[18px] font-medium text-c-text">Bibliografía</h2>
                <ul className="mt-2 space-y-1.5">
                  {materia.bibliography.map((item) => (
                    <li key={item.id} className="text-[13px] leading-relaxed text-c-text">{item.raw}</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      {dialog === "rename" && <RenameDialog materia={materia} onClose={() => setDialog(null)} />}
      {dialog === "merge" && (
        <MergeDialog
          materia={materia}
          others={(materias ?? []).filter((m) => m.id !== materia.id)}
          onClose={() => setDialog(null)}
          onMerged={(target) => router.push(materiaHref(target))}
        />
      )}
      {dialog === "delete" && (
        <DeleteDialog
          materia={materia}
          count={classes.length}
          onClose={() => setDialog(null)}
          onDeleted={() => router.push("/materias")}
        />
      )}
    </div>
  );
}

function ProgrammeEmpty({ onImport, onManual }: { onImport: () => void; onManual: () => void }) {
  return (
    <div className="rounded-panel border border-dashed border-c-border bg-c-surface px-6 py-10 text-center">
      <h2 className="font-serif text-[20px] font-medium text-c-text">Todavía no tiene programa</h2>
      <p className="mx-auto mt-1.5 max-w-md text-[12px] leading-relaxed text-c-muted">
        Con las semanas y los temas, cada clase cae en su semana y ves qué temas ya se dieron.
      </p>
      <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <button type="button" onClick={onImport} className={primaryButton}>
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
          Cargá el programa
        </button>
        <button type="button" onClick={onManual} className={secondaryButton}>
          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
          Armalo a mano
        </button>
      </div>
    </div>
  );
}

function Programme({
  materia,
  classes,
  status,
  materias,
}: {
  materia: Materia;
  classes: StudySession[];
  status: Record<string, TopicStatus>;
  materias: Materia[];
}) {
  const weeks = [...materia.weeks].sort((a, b) => a.index - b.index);
  const topicsById = new Map(materia.topics.map((t) => [t.id, t]));
  const inWeek = new Set(weeks.flatMap((w) => w.topicIds));
  const loose = [...materia.topics].sort((a, b) => a.order - b.order).filter((t) => !inWeek.has(t.id));

  return (
    <section aria-labelledby="materia-programme" className="space-y-3">
      <h2 id="materia-programme" className="sr-only">Programa</h2>
      {weeks.map((week) => (
        <WeekCard
          key={week.id}
          materia={materia}
          week={week}
          topics={week.topicIds.map((id) => topicsById.get(id)).filter((t): t is Topic => !!t)}
          classes={classes.filter((s) => classWeek(materia, s)?.id === week.id)}
          status={status}
          materias={materias}
        />
      ))}
      {loose.length > 0 && (
        <div className="rounded-panel border border-c-border bg-c-surface p-4">
          <h3 className="text-[14px] font-semibold text-c-text">Temas sin semana</h3>
          <TopicList topics={loose} status={status} />
        </div>
      )}
    </section>
  );
}

function WeekCard({
  materia,
  week,
  topics,
  classes,
  status,
  materias,
}: {
  materia: Materia;
  week: Week;
  topics: Topic[];
  classes: StudySession[];
  status: Record<string, TopicStatus>;
  materias: Materia[];
}) {
  const title = `Semana ${week.index}`;
  const headingId = `semana-${week.index}-titulo`;
  return (
    <section
      id={`semana-${week.index}`}
      aria-labelledby={headingId}
      className="scroll-mt-20 rounded-panel border border-c-border bg-c-surface p-4 target:ring-2 target:ring-c-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={headingId} className="text-[14px] font-semibold text-c-text">{weekTitle(week.index, week.label)}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-c-muted">
            {week.startDate ? <span>Desde el {dayLabel(week.startDate)}</span> : <span>Sin fecha</span>}
            {week.noClass && (
              <span className="rounded-pill border border-c-border bg-c-surface-2 px-2 py-px text-[10px] font-medium text-c-muted">No hubo clase</span>
            )}
          </p>
        </div>
        <ActionMenu
          label={`Opciones de ${title}`}
          items={[
            { label: "No hubo clase", checked: !!week.noClass, onSelect: () => setWeekNoClass(materia.id, week.id, !week.noClass) },
          ]}
        />
      </div>
      {topics.length > 0 && <TopicList topics={topics} status={status} />}
      <ClassList classes={classes} materias={materias} empty={week.noClass ? null : "Sin clases grabadas esta semana."} />
    </section>
  );
}

function TopicList({ topics, status }: { topics: Topic[]; status: Record<string, TopicStatus> }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {topics.map((topic) => {
        const s = STATUS[status[topic.id] ?? "pendiente"];
        return (
          <li key={topic.id} className="flex items-start justify-between gap-3 text-[13px] text-c-text">
            <span className="min-w-0 break-words">{topic.title}</span>
            <span className={`shrink-0 rounded-pill border px-2 py-px text-[10px] font-medium ${s.className}`}>{s.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ClassList({ classes, materias, empty }: { classes: StudySession[]; materias: Materia[]; empty: string | null }) {
  if (classes.length === 0) {
    return empty ? <p className="mt-3 text-[12px] text-c-muted">{empty}</p> : null;
  }
  const sorted = [...classes].sort((a, b) => (a.classDate ?? "").localeCompare(b.classDate ?? ""));
  return (
    <ul className="mt-3 divide-y divide-c-border rounded-card border border-c-border">
      {sorted.map((session) => (
        <li key={session.id} className="flex items-center gap-2 px-2 py-1.5">
          <Link
            href={`/sessions/${session.id}`}
            className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-btn px-1.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring lg:min-h-9"
          >
            <span className="truncate text-[13px] font-medium text-c-text">{session.title}</span>
            {session.classDate && <span className="text-[11px] text-c-muted">{dayLabel(session.classDate)}</span>}
          </Link>
          <MoveClassMenu session={session} materias={materias} />
        </li>
      ))}
    </ul>
  );
}

function OutsideProgramme({ materia, classes, materias }: { materia: Materia; classes: StudySession[]; materias: Materia[] }) {
  const outside = classes.filter((s) => !classWeek(materia, s));
  if (outside.length === 0) return null;
  const title = materia.weeks.length > 0 ? "Fuera de programa" : "Clases";
  return (
    <section aria-labelledby="materia-outside" className="rounded-panel border border-c-border bg-c-surface p-4">
      <h2 id="materia-outside" className="text-[14px] font-semibold text-c-text">{title}</h2>
      {materia.weeks.length > 0 && (
        <p className="mt-0.5 text-[11px] text-c-muted">Clases sin semana. Con &ldquo;Mover a…&rdquo; las ponés en la suya.</p>
      )}
      <ClassList classes={outside} materias={materias} empty={null} />
    </section>
  );
}

function RenameDialog({ materia, onClose }: { materia: Materia; onClose: () => void }) {
  const [name, setName] = useState(materia.name);
  return (
    <DialogShell title="Renombrar materia" description="Sus clases muestran el nombre nuevo." onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          renameMateria(materia.id, name);
          onClose();
        }}
      >
        <label className="block">
          <span className={labelClass}>Nombre</span>
          <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={fieldClass} />
        </label>
        <DialogActions>
          <button type="button" onClick={onClose} className={secondaryButton}>Cancelar</button>
          <button type="submit" disabled={!name.trim()} className={primaryButton}>Guardar</button>
        </DialogActions>
      </form>
    </DialogShell>
  );
}

function MergeDialog({
  materia,
  others,
  onClose,
  onMerged,
}: {
  materia: Materia;
  others: Materia[];
  onClose: () => void;
  onMerged: (targetId: string) => void;
}) {
  const [target, setTarget] = useState(others[0]?.id ?? "");
  const targetName = others.find((m) => m.id === target)?.name ?? "la otra";
  return (
    <DialogShell
      title={`Fusionar ${materia.name}`}
      description={
        others.length === 0
          ? "No hay otra materia con la que fusionarla."
          : `Sus clases pasan a ${targetName}, que conserva su programa. ${materia.name} se elimina.`
      }
      onClose={onClose}
    >
      {others.length > 0 && (
        <label className="block">
          <span className={labelClass}>Fusionar con</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)} className={fieldClass}>
            {others.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </label>
      )}
      <DialogActions>
        <button type="button" onClick={onClose} className={secondaryButton}>Cancelar</button>
        <button
          type="button"
          disabled={!target}
          onClick={() => {
            mergeMaterias(materia.id, target);
            onClose();
            onMerged(target);
          }}
          className={primaryButton}
        >
          Fusionar
        </button>
      </DialogActions>
    </DialogShell>
  );
}

function DeleteDialog({
  materia,
  count,
  onClose,
  onDeleted,
}: {
  materia: Materia;
  count: number;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [deleteClasses, setDeleteClasses] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const run = (withClasses: boolean) => {
    deleteMateria(materia.id, { deleteClasses: withClasses });
    onClose();
    onDeleted();
  };
  const deleteLabel = count === 1 ? "Borrar también su clase" : `Borrar también sus ${count} clases`;

  return (
    <DialogShell
      title={`Eliminar ${materia.name}`}
      description={confirming ? undefined : "Se borran su programa y su bibliografía."}
      onClose={onClose}
    >
      {confirming ? (
        <>
          <p role="alert" className="rounded-card border border-c-red-border bg-c-red-soft p-3 text-[12px] leading-relaxed text-c-red">
            Se borran {classesLabel(count)} con su resumen, flashcards y quiz. No se puede deshacer.
          </p>
          <DialogActions>
            <button type="button" data-autofocus onClick={() => setConfirming(false)} className={secondaryButton}>Volver</button>
            <button type="button" onClick={() => run(true)} className={dangerButton}>Sí, borrar todo</button>
          </DialogActions>
        </>
      ) : (
        <>
          {count > 0 && (
            <fieldset className="space-y-2">
              <legend className="sr-only">Qué hacer con sus clases</legend>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-card border border-c-border p-3 has-[:checked]:border-c-blue-border has-[:checked]:bg-c-blue-soft">
                <input
                  type="radio"
                  name="delete-classes"
                  checked={!deleteClasses}
                  onChange={() => setDeleteClasses(false)}
                  className="mt-0.5 h-4 w-4 accent-[var(--c-blue)]"
                />
                <span className="text-[13px] text-c-text">
                  Mover sus clases a Sin materia
                  <span className="block text-[11px] text-c-muted">Quedan en la biblioteca, sin materia.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-card border border-c-border p-3 has-[:checked]:border-c-red-border has-[:checked]:bg-c-red-soft">
                <input
                  type="radio"
                  name="delete-classes"
                  checked={deleteClasses}
                  onChange={() => setDeleteClasses(true)}
                  className="mt-0.5 h-4 w-4 accent-[var(--c-red)]"
                />
                <span className="text-[13px] font-medium text-c-red">
                  {deleteLabel}
                  <span className="block text-[11px] font-normal">No se puede deshacer.</span>
                </span>
              </label>
            </fieldset>
          )}
          <DialogActions>
            <button type="button" onClick={onClose} className={secondaryButton}>Cancelar</button>
            {deleteClasses ? (
              <button type="button" onClick={() => setConfirming(true)} className={dangerButton}>
                {count === 1 ? "Borrar materia y 1 clase" : `Borrar materia y ${count} clases`}
              </button>
            ) : (
              <button type="button" onClick={() => run(false)} className={dangerButton}>Eliminar materia</button>
            )}
          </DialogActions>
        </>
      )}
    </DialogShell>
  );
}
