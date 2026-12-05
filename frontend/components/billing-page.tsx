"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CreditCard } from "lucide-react";
import { PageHeader } from "@/src/shared/components/PageHeader";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";

type PlanStatus = "trial" | "active" | "expired" | "open";
type Status = {
  plan: {
    status: PlanStatus;
    trialEndsAt: string | null;
    periodEndsAt: string | null;
    cancelAtPeriodEnd: boolean;
    price: { amount: number; currency: string } | null;
  };
  offer: { amount: number; currency: string; interval: string | null; name: string } | null;
  trialDays: number;
  billing: boolean;
};

const INTERVAL: Record<string, string> = { month: "por mes", year: "por año", week: "por semana", day: "por día" };

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("es-UY", { style: "currency", currency: currency.toUpperCase(), currencyDisplay: "code" })
    .format(cents / 100);
}

function day(iso: string) {
  return new Date(iso).toLocaleDateString("es-UY", { day: "numeric", month: "long" });
}

function daysLeft(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 3600 * 1000)));
}

const ERRORS: Record<string, string> = {
  checkout: "No pudimos abrir el pago. Probá de nuevo en un rato; no se te cobró nada.",
  portal: "No pudimos abrir la gestión de tu suscripción. Probá de nuevo en un rato.",
};

const primary = "inline-flex h-10 items-center justify-center gap-2 rounded-btn bg-c-text px-4 text-[13px] font-medium text-c-surface transition hover:opacity-90";
const secondary = "inline-flex h-10 items-center justify-center gap-2 rounded-btn border border-c-border bg-c-surface px-4 text-[13px] text-c-text transition hover:bg-c-surface-2";

/**
 * The user's plan: trial days left, the subscription and its renewal, and
 * the ways to subscribe or to cancel (both handled by Polar).
 */
export function BillingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageEntrance(rootRef);
  const params = useSearchParams();
  const paid = params.get("paid") === "1";
  // Back from Polar's portal (or right after paying): skip the plan cache.
  const fresh = paid || params.get("from") === "portal";
  const error = params.get("error");
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let tries = 0;
    const load = async () => {
      try {
        const res = await fetch(`/api/billing/status${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Status;
        if (!alive) return;
        setStatus(data);
        // Right after paying, Polar can take a few seconds to report the subscription.
        if (paid && data.plan.status !== "active" && ++tries < 6) setTimeout(load, 2500);
      } catch {
        if (alive) setFailed(true);
      }
    };
    load();
    return () => { alive = false; };
  }, [paid, fresh]);

  const offer = status?.offer;
  const priceLine = offer ? `${money(offer.amount, offer.currency)} ${INTERVAL[offer.interval ?? ""] ?? ""}`.trim() : null;

  return (
    <div ref={rootRef} className="space-y-4">
      <PageHeader title="Tu plan" description="La prueba, tu suscripción y cómo cancelarla." />

      <div data-enter="content" className="max-w-xl space-y-4">
        {error && ERRORS[error] && (
          <p role="alert" className="rounded-card border border-c-red-border bg-c-red-soft px-4 py-3 text-[12px] text-c-text">{ERRORS[error]}</p>
        )}
        {failed && (
          <p role="alert" className="rounded-card border border-c-red-border bg-c-red-soft px-4 py-3 text-[12px] text-c-text">
            No pudimos cargar tu plan. Recargá la página en un rato.
          </p>
        )}

        {!status && !failed && (
          <div className="h-[168px] animate-pulse rounded-panel border border-c-border bg-c-surface" aria-label="Cargando tu plan" />
        )}

        {status && (
          <section className="rounded-panel border border-c-border bg-c-surface p-5" aria-live="polite">
            {status.plan.status === "open" && (
              <>
                <h2 className="text-[15px] font-semibold text-c-text">Todo habilitado</h2>
                <p className="mt-1 text-[12px] leading-relaxed text-c-muted">
                  {status.billing
                    ? "No pudimos confirmar tu plan ahora, así que dejamos todo abierto. Probá de nuevo en unos minutos."
                    : "Los pagos todavía no están activos en esta versión: podés usar todas las funciones."}
                </p>
              </>
            )}

            {status.plan.status === "active" && (
              <>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-c-teal" aria-hidden="true" />
                  <h2 className="text-[15px] font-semibold text-c-text">{paid ? "¡Listo! Tu suscripción está activa" : "Suscripción activa"}</h2>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-c-muted">
                  {status.plan.price && <>{money(status.plan.price.amount, status.plan.price.currency)} · </>}
                  {status.plan.periodEndsAt &&
                    (status.plan.cancelAtPeriodEnd
                      ? `Cancelada: tenés acceso hasta el ${day(status.plan.periodEndsAt)} y no se te vuelve a cobrar.`
                      : `Se renueva el ${day(status.plan.periodEndsAt)}.`)}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href="/api/billing/portal" className={secondary}>
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    Cambiar tarjeta, ver facturas o cancelar
                  </a>
                </div>
              </>
            )}

            {(status.plan.status === "trial" || status.plan.status === "expired") && (
              <>
                <h2 className="text-[15px] font-semibold text-c-text">
                  {status.plan.status === "trial" && status.plan.trialEndsAt
                    ? `Te ${daysLeft(status.plan.trialEndsAt) === 1 ? "queda 1 día" : `quedan ${daysLeft(status.plan.trialEndsAt)} días`} de prueba`
                    : "Tu prueba terminó"}
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-c-muted">
                  {status.plan.status === "trial" && status.plan.trialEndsAt
                    ? `Hasta el ${day(status.plan.trialEndsAt)} usás todo sin pagar. Después, la IA (resúmenes, quiz, Stude, transcripción) pide una suscripción.`
                    : "Tus clases guardadas siguen acá. Para generar material nuevo y usar a Stude, suscribite."}
                </p>
                {paid && (
                  <p className="mt-2 text-[12px] text-c-text">Estamos confirmando tu pago con Polar; puede tardar unos segundos.</p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a href="/api/billing/checkout" className={primary}>
                    Suscribirme{priceLine ? ` · ${priceLine}` : ""}
                  </a>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-c-muted">
                  Pagás con tarjeta de crédito o débito, Apple Pay o Google Pay, desde cualquier país. El pago lo procesa Polar, que
                  emite la factura y suma los impuestos de tu país antes de confirmar. Se renueva solo y cancelás cuando quieras desde
                  esta página.
                </p>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
