"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sessionToken } from "@/lib/session-token";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { MicOff, Square, Loader2 } from "lucide-react";
import { IconRecord } from "@/components/brand/icons";
import { friendlyError } from "@/lib/friendly-error";
import { AUDIO_LIMITS } from "@/lib/constants";

/** The longest recording the demo transcribes; recording stops on its own there. */
const MAX_RECORDING_SECONDS = AUDIO_LIMITS.MAX_DURATION_MIN * 60;
import { startAudioCapture, stopAudioCapture, cancelAudioCapture, isRecording } from "@/lib/audio-capture";
import { createStudySession } from "@/lib/study-generator";
import { transcribeAudio, generateStudySession } from "@/lib/api";
import { upsertSession } from "@/lib/storage";
import { createInsights, createWelcomeChat, createMindMap } from "@/lib/session-utils";
import { useToastContext } from "@/components/toast-provider";
import { SessionSkeleton } from "@/components/session-skeleton";
import { ClassPlacementFields, useClassPlacement } from "@/components/materias/class-placement-fields";
import { talkedAboutFrom } from "@/lib/sentences";
import { localDayKey } from "@/lib/local-date";
import { getMateria, topicIdsWithClasses } from "@/lib/materias";
import { applyTopicPlacement, topicPlacementRequest } from "@/lib/topic-placement";

/**
 * Audio recorder widget — records from the browser mic, transcribes with
 * the transcription API, and creates a fully generated study session.
 *
 * State machine: idle → recording → transcribing → generating → success
 * Shows a {@link SessionSkeleton} during processing phases.
 * Falls back to local content generation if the AI endpoint fails.
 */
export function AudioRecorderWidget({ initialMateriaId = "" }: { initialMateriaId?: string } = {}) {
  const router = useRouter();
  const toast = useToastContext();
  const { getToken } = useAuth();
  const [state, setState] = useState<"idle" | "recording" | "transcribing" | "generating" | "processing" | "error">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const placement = useClassPlacement(initialMateriaId);
  // Read when the recording stops, so the class lands where the picker shows then.
  const placementRef = useRef(placement);
  useEffect(() => {
    placementRef.current = placement;
  });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const busyRef = useRef(false);
  const startDayRef = useRef("");
  // The last recording, kept so a failed transcription never loses the class.
  const [savedAudio, setSavedAudio] = useState<{ url: string; name: string } | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    return () => {
      if (savedAudio) URL.revokeObjectURL(savedAudio.url);
    };
  }, [savedAudio]);

  // While recording: keep the screen on, warn before closing the tab, and ask
  // before following a link inside the app (that would stop the recording).
  useEffect(() => {
    if (state !== "recording") return;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((lock) => { wakeLockRef.current = lock; }).catch(() => {});
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const onLinkClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement | null)?.closest?.("a[href]");
      if (!link) return;
      if (!window.confirm("Estás grabando. Si salís de esta página se pierde la grabación. ¿Salir igual?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onLinkClick, true);
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [state]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (isRecording()) cancelAudioCapture();
    };
  }, []);

  const startRecording = useCallback(async () => {
    // "Nueva materia…" open with no name: ask for it before recording.
    if (!placementRef.current.canStart()) return;
    // The class is dated the day the recording starts, even if it ends after midnight.
    startDayRef.current = localDayKey(new Date());
    placementRef.current.startClockDate();
    if (intervalRef.current) clearInterval(intervalRef.current);
    try {
      setErrorMsg("");
      setState("recording");
      setElapsed(0);
      await startAudioCapture();

      // Wall-clock time, not a tick count: browsers throttle intervals in
      // background tabs and on a locked phone, and counting ticks would let
      // the recording run past the limit.
      const startedAt = Date.now();
      intervalRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startedAt) / 1000));
      }, 1000);
      setSavedAudio((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    } catch (err) {
      const errorMessage = friendlyError(err);
      setState("error");
      setErrorMsg(errorMessage);
      toast.error("Error de grabación", errorMessage);
    }
  }, [toast]);

  const stopRecording = useCallback(async () => {
    // Guard against double-clicks: a second stopAudioCapture would reject
    // (no active recording) and surface a spurious error mid-flow.
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }

      setState("transcribing");

      const result = await stopAudioCapture();
      const stamp = new Date();
      const ext = result.mimeType.includes("mp4") ? "m4a" : result.mimeType.includes("ogg") ? "ogg" : "webm";
      const fileName = `grabacion-${stamp.toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${ext}`;
      setSavedAudio((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url: URL.createObjectURL(result.blob), name: fileName };
      });

      // Step 1: Transcribe audio with Whisper
      let rawText = "";
      let segments: { start: number; text: string }[] = [];
      try {
        const audioFile = new File([result.blob], fileName, { type: result.mimeType });
        const token = await sessionToken(getToken);
        const transcription = await transcribeAudio(audioFile, undefined, undefined, { token: token || undefined });
        rawText = transcription.text || "";
        segments = transcription.segments;
        if (rawText.length < 10) {
          toast.warning("Transcripción muy corta", "El audio no generó suficiente texto.");
        }
      } catch (transcribeErr) {
        const errorMessage = `${friendlyError(transcribeErr)} Tu grabación no se perdió: descargala y subila de nuevo cuando quieras.`;
        toast.error("No se pudo transcribir la grabación", errorMessage);
        setState("error");
        setErrorMsg(errorMessage);
        return;
      }

      // Step 2: Create local session with transcript
      const session = createStudySession({
        title: `Grabación del ${stamp.toLocaleDateString("es-UY", { day: "numeric", month: "numeric" })}, ${stamp.toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", hour12: false })}`,
        // Always written, "" ("Sin materia") included: no subject is guessed.
        // A materia typed in the open "Nueva materia…" panel is created now.
        // (Recording cannot start with that panel empty; should it be, the
        // class still lands, in "Sin materia", rather than being lost.)
        ...(placementRef.current.placement() ?? {
          materiaId: "",
          course: "",
          classDate: startDayRef.current || localDayKey(stamp),
          weekPlacement: "ai" as const,
        }),
        fileName,
        fileType: result.mimeType,
        notes: rawText,
        segments,
      });

      // Step 3: AI enhancement if we got a real transcript
      if (rawText.length > 30) {
        setState("generating");
        try {
          const token = await sessionToken(getToken);
          const materia = session.materiaId ? getMateria(session.materiaId) : null;
          const placementAsk = topicPlacementRequest(materia, session, materia ? topicIdsWithClasses(materia.id) : undefined);
          const ai = await generateStudySession({ transcript: rawText, language: "auto", ...placementAsk }, token || undefined);
          if (ai.summary?.trim()) session.summary = ai.summary;
          if (ai.keyConcepts.length > 0) session.keyConcepts = ai.keyConcepts;
          if (ai.flashcards.length > 0) session.flashcards = ai.flashcards;
          if (ai.quiz.length > 0) session.quiz = ai.quiz;
          if (ai.actionItems.length > 0) session.actionItems = ai.actionItems;
          session.insights = ai.insights.length > 0 ? ai.insights : createInsights(session);
          if (ai.mindMap?.children?.length) session.mindMap = ai.mindMap;
          if (!session.mindMap?.children?.length) session.mindMap = createMindMap(session);
          session.chatHistory = createWelcomeChat(session);
          session.talkedAbout = talkedAboutFrom(session.summary);
          Object.assign(session, applyTopicPlacement(session, materia, placementAsk, ai));
        } catch (aiErr) {
          toast.warning("La IA no respondió", `${friendlyError(aiErr)} Armamos el material con lo que hay en el navegador.`);
        }
      }

      const saved = upsertSession(session);
      if (!saved) {
        toast.error("No se pudo guardar la sesión", "El almacenamiento local está lleno. Eliminá sesiones viejas o exportá el contenido.");
        setState("error");
        setErrorMsg("Almacenamiento lleno");
        return;
      }
      toast.success("Grabación procesada", "Tu sesión está lista para estudiar.");
      router.push(`/sessions/${session.id}`);
    } catch (err) {
      const errorMessage = friendlyError(err);
      setState("error");
      setErrorMsg(errorMessage);
      toast.error("No se pudo procesar la grabación", errorMessage);
    } finally {
      busyRef.current = false;
    }
  }, [router, toast, getToken]);

  // At the demo's limit the recording stops by itself and goes on to transcription.
  useEffect(() => {
    if (state === "recording" && elapsed >= MAX_RECORDING_SECONDS) {
      toast.info("Llegaste al máximo de la grabación", `Se cortó a los ${AUDIO_LIMITS.MAX_DURATION_MIN} min y la estamos procesando. Para seguir, empezá otra grabación.`);
      void stopRecording();
    }
  }, [state, elapsed, stopRecording, toast]);

  const cancel = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    cancelAudioCapture();
    setState("idle");
    setElapsed(0);
  }, []);

  if (state === "transcribing" || state === "generating" || state === "processing") {
    return (
      <div className="rounded-panel border border-c-border bg-c-surface p-5">
        <SessionSkeleton phase={state === "processing" ? "generating" : state} />
      </div>
    );
  }

  return (
    <div className="rounded-panel border border-c-border bg-c-surface p-4">
      <div className="flex items-center gap-3">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
          state === "recording"
            ? "animate-pulse bg-c-red text-c-surface"
            : "border border-c-blue-border bg-c-blue-soft text-c-blue"
        }`}>
          <IconRecord className="h-5 w-5" />
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h3 className="text-[13px] font-semibold text-c-text">
            {state === "idle" && "Grabar audio"}
            {state === "recording" && "Grabando..."}
            {state === "error" && "Error de grabación"}
          </h3>
          <p className={state === "recording" ? "text-[20px] font-semibold text-c-text tabular-nums" : state === "error" ? "text-[11px] text-c-red" : "text-[11px] text-c-muted"}
             role={state === "recording" ? "timer" : undefined}
             aria-label={state === "recording" ? `Tiempo de grabación: ${formatTime(elapsed)}` : undefined}
          >
            {state === "idle" && `Grabá desde el micrófono, hasta ${AUDIO_LIMITS.MAX_DURATION_MIN} min por grabación. Dejá esta página abierta mientras grabás. Antes de grabar una clase, pedile permiso al docente: su voz y la de tus compañeros son datos personales.`}
            {state === "recording" && <>{formatTime(elapsed)}<span className="ml-1 text-[11px] font-normal text-c-muted">/ {formatTime(MAX_RECORDING_SECONDS)}</span></>}
            {state === "error" && errorMsg}
          </p>
        </div>
      </div>

      {state === "idle" && (
        <div className="mt-4">
          <div className="max-w-md">
            <ClassPlacementFields state={placement} />
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {state === "idle" && (
          <button
            onClick={startRecording}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-c-red px-4 text-[12px] font-medium text-c-surface transition hover:opacity-90"
          >
            <IconRecord className="h-4 w-4" />
            Iniciar grabación
          </button>
        )}

        {state === "recording" && (
          <>
            <button
              onClick={stopRecording}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-c-blue px-4 text-[12px] font-medium text-c-on-blue transition hover:opacity-90"
            >
              <Square className="h-4 w-4" />
              Detener y crear sesión
            </button>
            <button
              onClick={cancel}
              className="inline-flex h-9 items-center gap-2 rounded-btn border border-c-border px-4 text-[12px] text-c-muted transition hover:bg-c-surface-2"
            >
              <MicOff className="h-4 w-4" />
              Cancelar
            </button>
          </>
        )}

        {state === "error" && savedAudio && (
          <a
            href={savedAudio.url}
            download={savedAudio.name}
            className="inline-flex h-9 items-center gap-2 rounded-btn bg-c-blue px-4 text-[12px] font-medium text-c-on-blue transition hover:opacity-90"
          >
            Descargar grabación
          </a>
        )}
        {state === "error" && (
          <button
            onClick={() => { setState("idle"); setErrorMsg(""); }}
            className="inline-flex h-9 items-center gap-2 rounded-btn border border-c-border px-4 text-[12px] text-c-muted transition hover:bg-c-surface-2"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
