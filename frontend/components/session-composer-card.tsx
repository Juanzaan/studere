"use client";

import { memo, type ComponentType, ChangeEvent, FormEvent, useMemo, useState, useEffect, useRef } from "react";
import { sessionToken } from "@/lib/session-token";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useScaleBounce } from "@/src/shared/hooks/useAnimations";
import { CheckCircle2, Link2, Loader2, Plus, ScreenShare, Video, X } from "lucide-react";
import { IconAI, IconRecord, IconUpload } from "@/components/brand/icons";
import { createStudySession } from "@/lib/study-generator";
import { generateStudySession, readBoardPhoto, transcribeAudio } from "@/lib/api";
import { upsertSession } from "@/lib/storage";
import { StudySession } from "@/lib/types";
import { createInsights, createWelcomeChat, createMindMap } from "@/lib/session-utils";
import { friendlyError } from "@/lib/friendly-error";
import { validateAudioFile, getProcessingDescription, getAudioSizeLabel } from "@/lib/audio-validation";
import { useToastContext } from "@/components/toast-provider";
import { SessionSkeleton } from "@/components/session-skeleton";
import { ClassPlacementFields, useClassPlacement } from "@/components/materias/class-placement-fields";
import { talkedAboutFrom } from "@/lib/sentences";
import { getMateria, topicIdsWithClasses } from "@/lib/materias";
import { applyTopicPlacement, topicPlacementRequest } from "@/lib/topic-placement";


/**
 * Available session creation modes.
 * - upload: Upload audio/video/text file for transcription
 * - record: Live microphone recording
 * - online: Class in progress (Meet/Zoom/Teams) with context and link
 * - url: Transcribe from a remote URL (YouTube, Drive, etc.)
 * - screen: Screen recording for tutorials and demos
 */
type ComposerMode = "upload" | "record" | "online" | "url" | "screen";

/** "~1 minuto", "~3 minutos" or "2 a 4 minutos". */
function formatEta({ min, max }: { min: number; max: number }) {
  if (min === max) return `~${min} ${min === 1 ? "minuto" : "minutos"}`;
  return `${min} a ${max} minutos`;
}

const MODE_COPY: Record<ComposerMode, { label: string; hint: string; icon: ComponentType<{ className?: string }>; templateId: StudySession["templateId"] }> = {
  upload: {
    label: "Subir y transcribir",
    hint: "Subí audio, video, texto o una foto del pizarrón. Si es la grabación de una clase, usala solo si tenés permiso del docente.",
    icon: IconUpload,
    templateId: "class-summary",
  },
  record: {
    label: "Grabar audio",
    hint: "Preparado para notas de voz y clases rápidas desde el navegador.",
    icon: IconRecord,
    templateId: "class-summary",
  },
  online: {
    label: "Clase en vivo",
    hint: "Pensado para Meet, Zoom o Teams. En esta fase crea la sesión con contexto y enlace.",
    icon: Video,
    templateId: "meeting-notes",
  },
  url: {
    label: "Transcribir desde URL",
    hint: "Pegá una URL de YouTube, Drive o recurso remoto para usarla como fuente.",
    icon: Link2,
    templateId: "class-summary",
  },
  screen: {
    label: "Grabar pantalla",
    hint: "Preparado para clases online, tutoriales y demos con captura de pantalla.",
    icon: ScreenShare,
    templateId: "exam-review",
  },
};

async function readOptionalText(file: File | null) {
  if (!file) return "";
  const lower = file.name.toLowerCase();
  const isReadableText = file.type.startsWith("text/") || lower.endsWith(".txt") || lower.endsWith(".md");
  if (!isReadableText) return "";
  return file.text();
}

/** Whether the attached file can feed the AI: transcribable media, a board photo or readable text. */
function canFileFeedAI(file: File | null): boolean {
  if (!file) return false;
  const lower = file.name.toLowerCase();
  return (
    file.type.startsWith("audio/") ||
    file.type.startsWith("video/") ||
    file.type.startsWith("image/") ||
    file.type.startsWith("text/") ||
    lower.endsWith(".txt") ||
    lower.endsWith(".md")
  );
}

/** Text files larger than this are skipped (storage size + AI payload). */
const MAX_TEXT_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Props for the SessionComposerCard component.
 */
type SessionComposerCardProps = {
  /** Which creation mode to display (determines icon, hint text, and template) */
  mode: ComposerMode;
  /** Optional callback fired after a session is successfully created */
  onCreated?: () => void;
  /** Materia chosen when the card opens (`/dashboard?nueva=1&materia=<id>`). */
  initialMateriaId?: string;
  /** Scroll the card into view and focus the title on mount (opened from a link). */
  autoFocus?: boolean;
};

/**
 * Session creation form card.
 *
 * Supports 5 creation modes (upload, record, online, url, screen).
 * When AI is enabled, transcribes audio/video files and generates study content
 * via the AI API. Falls back to local content generation if AI fails.
 * Shows a {@link SessionSkeleton} during the transcribing/generating phases.
 *
 * @param {SessionComposerCardProps} props
 * @param {ComposerMode} props.mode - Creation mode
 * @param {() => void} [props.onCreated] - Callback after successful creation
 */
export function SessionComposerCard({ mode, onCreated, initialMateriaId = "", autoFocus = false }: SessionComposerCardProps) {
  const router = useRouter();
  const toast = useToastContext();
  const { getToken } = useAuth();
  const cardRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const placement = useClassPlacement(initialMateriaId);
  const [notes, setNotes] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [useAI, setUseAI] = useState(true);
  const [aiStatus, setAiStatus] = useState<"idle" | "transcribing" | "generating" | "success" | "fallback">("idle");
  const [progressMsg, setProgressMsg] = useState("");
  const [audioValidation, setAudioValidation] = useState<ReturnType<typeof validateAudioFile> | null>(null);

  const modeConfig = useMemo(() => MODE_COPY[mode], [mode]);
  const ModeIcon = modeConfig.icon;

  useScaleBounce(cardRef, { fromScale: 0.95, duration: 0.4 });

  useEffect(() => {
    if (!autoFocus) return;
    cardRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
    titleRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) return;
    // Where the class goes, as the screen shows it: a materia typed in the
    // open "Nueva materia…" panel is created now; with no name typed the
    // panel asks for one and nothing is created.
    const where = placement.placement();
    if (!where) return;

    setIsCreating(true);
    setAiStatus("idle");
    try {
      let fileText = "";
      if (file) {
        const lower = file.name.toLowerCase();
        const isReadableText = file.type.startsWith("text/") || lower.endsWith(".txt") || lower.endsWith(".md");
        if (isReadableText && file.size > MAX_TEXT_FILE_BYTES) {
          toast.warning("Archivo de texto muy grande", "El archivo supera los 2MB y no se pudo leer. Pegá el texto en Notas o transcripción.");
        } else {
          fileText = await readOptionalText(file);
        }
      }
      // Typed notes first, then the attached text: both reach the AI.
      let rawText = [notes.trim(), fileText.trim()].filter(Boolean).join("\n\n");
      // Timed segments from a transcription; they keep the class minutes.
      let segments: { start: number; text: string }[] | undefined;

      const isAudioVideo = file && (file.type.startsWith("audio/") || file.type.startsWith("video/"));
      const isPhoto = Boolean(file?.type.startsWith("image/"));

      if (isPhoto && !useAI) {
        toast.warning("La foto necesita la IA", "Activá la IA para leer el pizarrón, o pegá el texto en Notas.");
        setIsCreating(false);
        return;
      }
      const isReadableTextFile = file && (file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name));

      // AI promised but nothing usable attached: a file the app cannot transcribe
      // or read (e.g. a PDF) would otherwise build a session on boilerplate that
      // names the file without quoting any of its content.
      if (useAI && file && !isAudioVideo && !isPhoto && !isReadableTextFile && !rawText) {
        toast.warning(
          "No se pudo leer el archivo",
          "Adjuntá un audio, video o texto (.txt/.md) para que la IA genere contenido, o pegá apuntes en Notas."
        );
        setIsCreating(false);
        return;
      }

      // Confirm if large file
      if (audioValidation && audioValidation.requiresConfirmation) {
        const confirmed = window.confirm(
          `${audioValidation.message}\n\n` +
          `Tiempo estimado: ${formatEta(audioValidation.estimatedProcessingTime)}.\n\n` +
          `¿Querés seguir?`
        );
        if (!confirmed) {
          setIsCreating(false);
          return;
        }
      }

      // Step 1: If audio/video file + AI enabled → transcribe first
      if (useAI && isAudioVideo && file) {
        setAiStatus("transcribing");
        try {
          const token = await sessionToken(getToken);
          const transcription = await transcribeAudio(file, undefined, (msg) => setProgressMsg(msg), { token: token || undefined });
          if (transcription.text) {
            rawText = transcription.text;
            segments = transcription.segments;
          }
          if (rawText.length < 10) {
            toast.warning("Transcripción muy corta", "El audio no generó suficiente texto. Continuando con datos locales.");
          }
        } catch (transcribeError) {
          toast.error("Error al transcribir audio", friendlyError(transcribeError));
          setAiStatus("idle");
          setProgressMsg("");
          setIsCreating(false);
          return;
        }
      }

      // Step 1b: a photo of the board becomes text; typed notes stay above it.
      if (useAI && isPhoto && file) {
        setAiStatus("transcribing");
        setProgressMsg("Leyendo la foto del pizarrón...");
        try {
          const token = await sessionToken(getToken);
          const boardText = await readBoardPhoto(file, token || undefined);
          rawText = [notes.trim(), boardText].filter(Boolean).join("\n\n");
        } catch (photoError) {
          toast.error("No se pudo leer la foto", friendlyError(photoError));
          setAiStatus("idle");
          setProgressMsg("");
          setIsCreating(false);
          return;
        }
      }

      // Step 2: Create local session (instant fallback structure). The
      // materia is always written, "" included, so no subject is guessed.
      const session = createStudySession({
        title: title.trim(),
        ...where,
        fileName: file?.name,
        fileType: file?.type || (mode === "record" ? "audio/webm" : undefined),
        notes: rawText,
        sourceUrl: sourceUrl.trim() || undefined,
        templateId: modeConfig.templateId,
        segments,
      });

      // Step 3: AI enhancement if enabled and there's real text
      if (useAI && rawText.length > 30) {
        setAiStatus("generating");
        setProgressMsg("");
        try {
          const token = await sessionToken(getToken);
          const materia = session.materiaId ? getMateria(session.materiaId) : null;
          const placementAsk = topicPlacementRequest(materia, session, materia ? topicIdsWithClasses(materia.id) : undefined);
          const ai = await generateStudySession({
            transcript: rawText,
            language: "auto",
            summaryFocus: title.trim(),
            ...placementAsk,
          }, token || undefined);

          // Merge AI results into the session
          session.summary = (ai.summary && ai.summary.length > 0) ? ai.summary : session.summary;
          session.keyConcepts = ai.keyConcepts.length > 0 ? ai.keyConcepts : session.keyConcepts;
          session.flashcards = ai.flashcards.length > 0 ? ai.flashcards : session.flashcards;
          session.quiz = ai.quiz.length > 0 ? ai.quiz : session.quiz;
          session.actionItems = ai.actionItems.length > 0 ? ai.actionItems : session.actionItems;
          // The local insights counted the local concepts; count what the AI made.
          session.insights = ai.insights.length > 0 ? ai.insights : createInsights(session);
          if (ai.mindMap?.children?.length) session.mindMap = ai.mindMap;

          // Rebuild derived fields from AI content
          if (!session.mindMap?.children?.length) {
            session.mindMap = createMindMap(session);
          }
          session.chatHistory = createWelcomeChat(session);
          session.talkedAbout = talkedAboutFrom(session.summary);
          Object.assign(session, applyTopicPlacement(session, materia, placementAsk, ai));

          setAiStatus("success");
        } catch (aiError) {
          toast.warning("La IA no respondió", `${friendlyError(aiError)} Armamos el material con lo que hay en el navegador.`);
          setAiStatus("fallback");
        }
      }

      const saved = upsertSession(session);
      if (!saved) {
        toast.error("No se pudo guardar la sesión", "El almacenamiento local está lleno. Eliminá sesiones viejas o exportá el contenido.");
        setIsCreating(false);
        return;
      }
      toast.success("Sesión creada", `"${session.title}" está lista para estudiar.`);
      onCreated?.();
      router.push(`/sessions/${session.id}`);
    } catch (error) {
      toast.error("No se pudo crear la sesión", friendlyError(error));
      setAiStatus("idle");
      setProgressMsg("");
      setIsCreating(false);
    } finally {
      setIsCreating(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;
    setFile(selectedFile);
    
    // Validate if it's an audio/video file
    if (selectedFile && (selectedFile.type.startsWith("audio/") || selectedFile.type.startsWith("video/"))) {
      const validation = validateAudioFile(selectedFile);
      setAudioValidation(validation);
      
      // If invalid, show alert immediately
      if (!validation.valid) {
        alert(validation.message);
        setFile(null);
        setAudioValidation(null);
      }
    } else {
      setAudioValidation(null);
    }
  }

  return (
    <section ref={cardRef} data-tutorial="composer" className="relative rounded-panel border border-c-border bg-c-surface p-5">
      {(aiStatus === "transcribing" || aiStatus === "generating") ? (
        <SessionSkeleton phase={aiStatus} progressMsg={progressMsg} source={file?.type.startsWith("image/") ? "photo" : file && (file.type.startsWith("audio/") || file.type.startsWith("video/")) ? "audio" : "text"} />
      ) : (
      <>
      {isCreating && (
        <div className="absolute inset-0 z-10 cursor-not-allowed rounded-panel" aria-hidden="true" />
      )}
      <div className={`flex items-start gap-3 ${isCreating ? "opacity-50" : ""}`}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn border border-c-blue-border bg-c-blue-soft text-c-blue">
          <ModeIcon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[20px] font-medium text-c-text">Crear nueva sesión de estudio</h2>
          <p className="mt-1 max-w-2xl text-[12px] text-c-muted">{modeConfig.hint}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="space-y-1.5">
            <span className="block text-[10px] font-medium uppercase tracking-wide text-c-muted">Título de la sesión</span>
            <input
              ref={titleRef}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ej. Marketing digital — clase 3"
              disabled={isCreating}
              className="h-11 w-full rounded-input border border-c-border bg-c-surface-2 px-4 text-[16px] text-c-text outline-hidden placeholder:text-c-muted focus:border-c-blue-border disabled:opacity-50 disabled:cursor-not-allowed lg:h-9 lg:text-[12px]"
            />
          </label>
          <ClassPlacementFields state={placement} disabled={isCreating} />
        </div>

        {(mode === "url" || mode === "online") && (
          <label className="space-y-1.5">
            <span className="block text-[10px] font-medium uppercase tracking-wide text-c-muted">URL de origen</span>
            <input
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://..."
              disabled={isCreating}
              className="h-9 w-full rounded-input border border-c-border bg-c-surface-2 px-4 text-[12px] text-c-text outline-hidden placeholder:text-c-muted focus:border-c-blue-border disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </label>
        )}

        <div className={`space-y-2 ${isCreating ? "pointer-events-none opacity-50" : ""}`}>
          <span className="block text-[10px] font-medium uppercase tracking-wide text-c-muted">Archivo base</span>
          <label
            className={`block cursor-pointer overflow-hidden rounded-input border border-dashed p-5 transition ${
              file ? "border-c-blue-border bg-c-blue-soft" : "border-c-border bg-c-surface-2 hover:border-c-blue-border"
            }`}
          >
            <input
              type="file"
              accept="audio/*,video/*,image/*,.txt,.md,text/plain"
              onChange={handleFileChange}
              className="sr-only"
            />
            <div className="flex items-start gap-3">
              <div className={`flex h-9 w-9 items-center justify-center rounded-btn border ${
                file ? "border-c-blue-border bg-c-surface text-c-blue" : "border-c-border bg-c-surface text-c-muted"
              }`}>
                <IconUpload className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium text-c-text">
                  {file ? "Archivo listo" : "Elegí un archivo o sacá una foto del pizarrón"}
                </p>
                <p className="mt-1 text-[11px] text-c-muted">
                  Audio, video, una foto del pizarrón o de tus apuntes, o un archivo .txt o .md.
                </p>
              </div>
            </div>
          </label>
          <p className="mt-2 text-[11px] leading-relaxed text-c-muted">
            Con la IA activada, lo que subís se manda a un proveedor de IA para procesarlo y no se usa para entrenar modelos. La foto no se guarda en el servidor; tus sesiones quedan en este navegador.{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-c-text">Privacidad</a>
          </p>

          {file && (
            <>
              <div className="flex items-center justify-between rounded-card border border-c-teal-border bg-c-teal-soft px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-c-teal">{file.name}</p>
                  <p className="text-[11px] text-c-teal opacity-70">{file.type || "Tipo desconocido"}</p>
                </div>
                <div className="ml-3 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-c-teal" />
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setAudioValidation(null);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-btn border border-c-border text-c-muted transition hover:bg-c-surface-2 hover:text-c-text"
                    aria-label="Quitar archivo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {audioValidation && (
                <div className={`rounded-card border p-3 text-[11px] ${
                  audioValidation.category === "small" 
                    ? "border-c-teal-border bg-c-teal-soft"
                    : audioValidation.category === "medium"
                    ? "border-c-blue-border bg-c-blue-soft"
                    : "border-c-amber-border bg-c-amber-soft"
                }`}>
                  <p className={`font-semibold ${
                    audioValidation.category === "small" ? "text-c-teal"
                      : audioValidation.category === "medium" ? "text-c-blue"
                      : "text-c-amber"
                  }`}>
                    Archivo: {getAudioSizeLabel(audioValidation.sizeMB)} (~{audioValidation.estimatedMinutes} min)
                  </p>
                  <p className={`mt-1 ${
                    audioValidation.category === "small" ? "text-c-teal"
                      : audioValidation.category === "medium" ? "text-c-blue"
                      : "text-c-amber"
                  } opacity-80`}>
                    {getProcessingDescription(audioValidation.category)}
                  </p>
                  <p className={`mt-1 ${
                    audioValidation.category === "small" ? "text-c-teal"
                      : audioValidation.category === "medium" ? "text-c-blue"
                      : "text-c-amber"
                  } opacity-70`}>
                    Tiempo estimado: {formatEta(audioValidation.estimatedProcessingTime)}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <label className="block space-y-2">
          <span className="block text-[10px] font-medium uppercase tracking-wide text-c-muted">Notas o transcripción</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={6}
            placeholder="Pegá apuntes, un transcript o contexto para que Studere genere resumen, conceptos, flashcards, quiz y plan de repaso."
            disabled={isCreating}
            className={`w-full rounded-input border bg-c-surface-2 px-4 py-3 text-[12px] leading-relaxed text-c-text outline-hidden placeholder:text-c-muted disabled:opacity-50 disabled:cursor-not-allowed ${
              useAI && !notes.trim() && !file ? "border-c-amber-border" : "border-c-border"
            }`}
          />
          {useAI && !notes.trim() && !file && (
            <p className="text-[11px] text-c-amber">Subí un audio/video o pegá apuntes para que la IA genere contenido de calidad.</p>
          )}
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isCreating || !title.trim()}
            className="inline-flex h-9 items-center gap-2 rounded-btn bg-c-blue px-4 text-[12px] font-medium text-c-on-blue transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : useAI && (notes.trim() || canFileFeedAI(file)) ? (
              <IconAI className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {isCreating ? "Creando..." : useAI && (notes.trim() || canFileFeedAI(file)) ? "Crear con IA" : "Crear sesión"}
          </button>

          <label className="flex cursor-pointer items-center gap-2">
            <div className="relative">
              <input
                type="checkbox"
                checked={useAI}
                onChange={(e) => setUseAI(e.target.checked)}
                className="sr-only"
              />
              <div className={`h-5 w-9 rounded-full transition ${useAI ? "bg-c-blue" : "bg-c-surface-2 border border-c-border"}`} />
              <div className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition ${useAI ? "translate-x-4" : "translate-x-0"}`} />
            </div>
            <span className="text-[11px] font-medium text-c-muted">Con IA</span>
          </label>

          <p className="text-[11px] text-c-muted">
            {modeConfig.templateId === "class-summary" ? "Resumen de clase" : modeConfig.templateId === "exam-review" ? "Repaso de examen" : "Notas de reunión"}
          </p>
        </div>
      </form>
      </>
      )}
    </section>
  );
}
