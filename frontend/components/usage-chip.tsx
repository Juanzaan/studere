"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SESSIONS_UPDATED_EVENT } from "@/lib/storage";

type UsageEntry = { limit: number; used: number; remaining: number };
type UsageResponse = {
  features: { ai: boolean; vision: boolean; transcription: boolean };
  usage: Record<"generate" | "chat" | "evaluate" | "transcribe" | "board" | "programme", UsageEntry>;
};

export const USAGE_LABELS: Record<keyof UsageResponse["usage"], string> = {
  generate: "Sesiones generadas",
  chat: "Mensajes a Stude",
  evaluate: "Ejercicios corregidos",
  transcribe: "Partes de audio transcritas",
  board: "Fotos del pizarrón leídas",
  programme: "Programas leídos",
};

/**
 * Today's AI quota from GET /api/usage, refreshed whenever sessions change
 * (a generation is the usual reason the numbers moved). `null` until the
 * first response and on any error: the routes enforce the quota anyway.
 */
export function useUsage(): UsageResponse | null {
  const [data, setData] = useState<UsageResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/usage", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as UsageResponse;
        if (!cancelled) setData(json);
      } catch {
        // The chip is informational; the routes enforce the quota anyway.
      }
    }
    load();
    window.addEventListener(SESSIONS_UPDATED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(SESSIONS_UPDATED_EVENT, load);
    };
  }, []);

  return data;
}

/** Compact remaining-generations badge for the top bar. */
export function UsageChip() {
  const data = useUsage();
  if (!data) return null;

  if (!data.features.ai) {
    return (
      <span className="inline-flex h-[28px] items-center rounded-btn border border-c-border px-[10px] font-mono text-[10px] uppercase tracking-[0.06em] text-c-muted">
        IA sin configurar
      </span>
    );
  }

  const { generate } = data.usage;
  const details = (Object.keys(USAGE_LABELS) as (keyof typeof USAGE_LABELS)[])
    .map((kind) => `${USAGE_LABELS[kind]}: ${data.usage[kind].remaining} de ${data.usage[kind].limit}`)
    .join("\n");

  return (
    <span
      title={`Cupo de la demo para hoy\n${details}`}
      className="inline-flex h-[28px] items-center gap-[6px] rounded-btn border border-c-border px-[10px] font-mono text-[10px] uppercase tracking-[0.06em] text-c-muted"
    >
      <span className={`h-[6px] w-[6px] rounded-full ${generate.remaining > 0 ? "bg-c-teal" : "bg-c-red"}`} aria-hidden="true" />
      te quedan {generate.remaining} de {generate.limit} hoy
    </span>
  );
}

/** The local time at which the quota resets (midnight UTC: 21:00 in Uruguay). */
function resetTime() {
  const now = new Date();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return `${reset.toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", hour12: false })} (tu hora)`;
}

const noSubscribe = () => () => {};

/**
 * The reset hour in the visitor's time zone. The server does not know that
 * zone, so it renders midnight UTC and the browser swaps in local time after
 * hydration (rendering local time on both sides would not match).
 */
function useResetTime() {
  return useSyncExternalStore(noSubscribe, resetTime, () => "00:00 UTC");
}

/** Dashboard card: what is left of today's demo quota, per feature. */
export function UsageCard({ className = "" }: { className?: string }) {
  const resetAt = useResetTime();
  const data = useUsage();

  return (
    <section className={`rounded-panel border border-c-border bg-c-surface p-4 ${className}`}>
      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-c-muted">Cupo de hoy</p>
      {!data ? (
        <p className="mt-2 text-[12px] text-c-muted">No pudimos cargar tu cupo ahora. Igual podés crear sesiones.</p>
      ) : !data.features.ai ? (
        <p className="mt-2 text-[12px] leading-relaxed text-c-muted">
          Esta instancia no tiene un modelo configurado: las sesiones se arman sin IA.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {(Object.keys(USAGE_LABELS) as (keyof typeof USAGE_LABELS)[])
            .filter((kind) => kind !== "transcribe" || data.features.transcription)
            .map((kind) => {
              const { remaining, limit } = data.usage[kind];
              return (
                <li key={kind}>
                  <div className="flex items-baseline justify-between text-[11px]">
                    <span className="text-c-muted">{USAGE_LABELS[kind]}</span>
                    <span className="tabular-nums text-c-text">
                      te quedan {remaining} de {limit}
                    </span>
                  </div>
                  <div className="mt-1 h-[3px] rounded-full bg-c-surface-2">
                    <div className="h-full rounded-full bg-c-blue" style={{ width: `${limit ? (remaining / limit) * 100 : 0}%` }} />
                  </div>
                </li>
              );
            })}
        </ul>
      )}
      <p className="mt-3 text-[10px] leading-relaxed text-c-muted">
        La demo usa un modelo real con límite diario por cuenta y por red. Se renueva todos los días a las {resetAt}.
      </p>
    </section>
  );
}
