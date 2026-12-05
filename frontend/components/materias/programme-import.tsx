"use client";

import { useId, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { FileUp, Loader2 } from "lucide-react";
import { importProgramme, ProgrammeImportError } from "@/lib/api";
import { programmeToMateria, replaceProgramme } from "@/lib/materias";
import { MAX_PROGRAMME_IMAGES, type Materia } from "@/lib/materia-types";
import { photosNotice, programmeKind, readProgrammeFile, readProgrammePhotos, type ProgrammeInput } from "@/lib/programme-input";
import { sessionToken } from "@/lib/session-token";
import { DialogActions, DialogShell, labelClass, primaryButton, secondaryButton } from "@/components/materias/dialog-shell";
import { ProgrammeEditor } from "@/components/materias/programme-editor";

const FAILED = "No pudimos leerlo; armalo a mano o probá con otra foto";

type Source = NonNullable<Materia["programmeSource"]>;
type Step =
  | { kind: "pick"; error?: string }
  | { kind: "reading" }
  | { kind: "review"; draft: Materia; source?: Source; failed?: string; notice?: string };

type Loaded = { input: ProgrammeInput; source: Source; notice?: string };

/**
 * "Cargá el programa": the student uploads the programme (PDF, photos, CSV
 * or text file) or pastes its text; `/api/import-programme` reads it and the
 * result opens in the programme editor to review. Nothing is stored until
 * "Guardar programa"; replacing a programme the materia already has asks
 * first. If the programme cannot be read, the editor opens empty to build it
 * by hand.
 */
export function ProgrammeImport({ materia, onDone }: { materia: Materia; onDone: () => void }) {
  const { getToken } = useAuth();
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const [pasted, setPasted] = useState("");
  const [pending, setPending] = useState<Materia | null>(null);
  const fileId = useId();
  const pasteId = useId();
  const hasProgramme = materia.weeks.length > 0 || materia.topics.length > 0;

  async function read(load: () => Promise<Loaded>) {
    // "Leyendo" from the start: a PDF can take a while to parse and render,
    // and the picker stays locked meanwhile.
    setStep({ kind: "reading" });
    let loaded: Loaded;
    try {
      loaded = await load();
    } catch (error) {
      setStep({ kind: "pick", error: error instanceof Error ? error.message : FAILED });
      return;
    }
    try {
      const draft = await importProgramme(loaded.input, await sessionToken(getToken));
      setStep({ kind: "review", draft: programmeToMateria(draft, materia), source: loaded.source, notice: loaded.notice });
    } catch (error) {
      // A refusal with a reason the student can act on (bad input, photos
      // disabled, plan, quota) shows the server's message; anything else
      // (unreadable, provider down) gets the hand-made route.
      const explained = error instanceof ProgrammeImportError && [400, 402, 429, 503].includes(error.status);
      const { programmeSource: _previous, ...base } = materia;
      setStep({
        kind: "review",
        draft: { ...base, weeks: [], topics: [], bibliography: [] },
        failed: explained ? `${error.message} Mientras tanto, armalo a mano.` : FAILED,
      });
    }
  }

  function readFiles(files: File[]) {
    if (files.length === 0) return;
    void read(async () => {
      const importedAt = new Date().toISOString();
      if (files.length === 1) {
        const file = files[0];
        // The notice is for the review screen only: it is not sent.
        const { notice, ...input } = await readProgrammeFile(file);
        return { input, notice, source: { fileName: file.name, kind: programmeKind(file) ?? "text", importedAt } };
      }
      const images = await readProgrammePhotos(files);
      return {
        input: { images },
        notice: photosNotice(images.length, files.length),
        source: { fileName: files.map((file) => file.name).join(", "), kind: "image", importedAt },
      };
    });
  }

  function readPasted() {
    const text = pasted.trim();
    if (!text) return;
    void read(async () => ({
      input: { text },
      source: { fileName: "Texto pegado", kind: "text", importedAt: new Date().toISOString() },
    }));
  }

  function save(next: Materia, source?: Source) {
    const withSource = source ? { ...next, programmeSource: source } : next;
    if (hasProgramme) {
      setPending(withSource);
      return;
    }
    replaceProgramme(withSource);
    onDone();
  }

  if (step.kind === "review") {
    return (
      <div className="space-y-4">
        <div className="rounded-panel border border-c-border bg-c-surface p-4">
          <h2 className="font-serif text-[18px] font-medium text-c-text">Revisá el programa</h2>
          {step.failed ? (
            <p role="alert" className="mt-1.5 text-[12px] leading-relaxed text-c-amber">{step.failed}</p>
          ) : (
            <p className="mt-1.5 text-[12px] leading-relaxed text-c-muted">
              Corregí lo que haga falta. No se guarda nada hasta que toques &ldquo;Guardar programa&rdquo;.
            </p>
          )}
          {step.notice && (
            <p role="status" className="mt-1.5 text-[12px] leading-relaxed text-c-amber">{step.notice}</p>
          )}
          <button type="button" onClick={() => setStep({ kind: "pick" })} className={`${secondaryButton} mt-3`}>
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            Probar con otro archivo
          </button>
        </div>
        <ProgrammeEditor
          materia={step.draft}
          onDone={onDone}
          onSave={(next) => save(next, step.source)}
        />
        {pending && (
          <DialogShell
            title="¿Reemplazar el programa?"
            description="Esto reemplaza el programa actual. Las clases de semanas que ya no están quedan fuera de programa."
            onClose={() => setPending(null)}
          >
            <DialogActions>
              <button type="button" data-autofocus onClick={() => setPending(null)} className={secondaryButton}>
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  replaceProgramme(pending);
                  setPending(null);
                  onDone();
                }}
                className={primaryButton}
              >
                Reemplazar
              </button>
            </DialogActions>
          </DialogShell>
        )}
      </div>
    );
  }

  const reading = step.kind === "reading";
  return (
    <section aria-labelledby="programme-import-title" className="rounded-panel border border-c-border bg-c-surface p-4 sm:p-5">
      <h2 id="programme-import-title" className="font-serif text-[18px] font-medium text-c-text">Cargá el programa</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-c-muted">
        Subí el PDF, una foto (hasta {MAX_PROGRAMME_IMAGES}) o un CSV del programa, o pegá el texto. Antes de guardarlo lo revisás.
      </p>

      <div className="mt-4">
        <label htmlFor={fileId} className={`${primaryButton} ${reading ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
          Subí el programa
          <span className="sr-only"> (PDF, foto, CSV o texto)</span>
        </label>
        <input
          id={fileId}
          type="file"
          multiple
          accept=".pdf,.csv,.txt,.md,image/*,application/pdf,text/csv,text/plain"
          disabled={reading}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            readFiles(files);
          }}
          className="sr-only"
        />
      </div>

      <div className="mt-4">
        <label htmlFor={pasteId} className={labelClass}>O pegá el texto del programa</label>
        <textarea
          id={pasteId}
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          disabled={reading}
          rows={6}
          placeholder="Semana 1: Cinemática. Semana 2: Dinámica…"
          className="w-full rounded-input border border-c-border bg-c-surface px-3 py-2 text-[13px] text-c-text outline-hidden placeholder:text-c-muted focus-visible:ring-2 focus-visible:ring-c-ring"
        />
      </div>

      {step.kind === "pick" && step.error && (
        <p role="alert" className="mt-3 rounded-card border border-c-red-border bg-c-red-soft p-3 text-[12px] text-c-red">{step.error}</p>
      )}
      <p aria-live="polite" className="mt-3 flex items-center gap-2 text-[12px] text-c-muted empty:hidden">
        {reading && (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Leyendo el programa…
          </>
        )}
      </p>

      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onDone} className={secondaryButton}>Cancelar</button>
        <button type="button" onClick={readPasted} disabled={reading || !pasted.trim()} className={primaryButton}>
          Leer el texto
        </button>
      </div>
    </section>
  );
}
