"use client";

import { Suspense, useState } from "react";
import { seedVariant, type SeedVariant } from "@/lib/seed-data";
import { SEED_TOPICS } from "@/lib/seed-content";

const courseCount = new Set(SEED_TOPICS.map((t) => t.course)).size;
import { useRouter, useSearchParams } from "next/navigation";

/**
 * Seed page: loads the hand-written demo classes into this browser.
 *
 * @see seedMockData
 */
export default function DevSeedPage() {
  return (
    <Suspense>
      <SeedPanel />
    </Suspense>
  );
}

function SeedPanel() {
  const [seeded, setSeeded] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const variant = (params.get("data") as SeedVariant) || "demo";

  function handleSeed() {
    setLoading(true);
    // Small delay so the UI updates before the potentially blocking localStorage write
    setTimeout(() => {
      try {
        seedVariant(variant);
        setSeeded(true);
      } catch (e) {
        console.error("Seed failed", e);
      } finally {
        setLoading(false);
      }
    }, 100);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-c-bg p-6">
      <div className="w-full max-w-md rounded-panel border border-c-border bg-c-surface p-8">
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.08em] text-c-muted">Desarrollo</p>
        <h1 className="mb-2 font-serif text-[26px] font-medium text-c-text">Cargar clases de ejemplo</h1>
        <p className="mb-6 text-[13px] leading-relaxed text-c-muted">
          Reemplaza lo que haya en este navegador por {SEED_TOPICS.length} clases de {courseCount} materias, con
          quizzes y repasos repartidos en la última semana. No toca nada en el servidor.
        </p>

        {seeded ? (
          <div className="space-y-4">
            <p className="rounded-card border border-c-teal-border bg-c-teal-soft p-3 text-[13px] text-c-teal" role="status">
              Listo. Las clases ya están en la biblioteca.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => router.push("/library")}
                className="flex-1 rounded-btn bg-c-blue px-4 py-2.5 text-[13px] font-semibold text-c-on-blue transition hover:opacity-90"
              >
                Ir a la biblioteca
              </button>
              <button
                onClick={() => router.push("/analytics")}
                className="flex-1 rounded-btn border border-c-border px-4 py-2.5 text-[13px] font-semibold text-c-text transition hover:bg-c-surface-2"
              >
                Ver estadísticas
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={handleSeed}
            disabled={loading}
            className="w-full rounded-btn bg-c-blue px-6 py-3 text-[14px] font-semibold text-c-on-blue transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Cargando…" : "Cargar clases de ejemplo"}
          </button>
        )}
      </div>
      {process.env.NODE_ENV !== "production" && (
        <div className="fixed bottom-4 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-neutral-200 p-1 font-sans text-[12px]">
          {(["demo", "worst", "empty", "one", "huge"] as const).map((v) => (
            <button key={v} onClick={() => { router.replace(`/dev/seed?data=${v}`); setSeeded(false); }}
              className={`rounded-full px-3 py-1 ${v === variant ? "bg-white text-black shadow-sm" : "text-neutral-600"}`}>
              {{ demo: "Demo", worst: "Worst case", empty: "Empty", one: "One", huge: "1,000 rows" }[v]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
