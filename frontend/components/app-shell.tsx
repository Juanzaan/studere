"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { AppTopbar } from "@/components/app-topbar";
import { Sidebar } from "@/components/sidebar";
import { ErrorBoundary } from "@/components/error-boundary";
import { SkipLinks } from "@/components/skip-links";
import { KoiPond } from "@/components/koi-pond";
import { ToastProvider, useToastContext } from "@/components/toast-provider";
import { STORAGE_FULL_EVENT } from "@/lib/local-storage-guard";
import { SESSIONS_UPDATED_EVENT } from "@/lib/storage";
import { measureStorageUsage, STORAGE_WARN_RATIO } from "@/lib/storage-usage";
import { STORAGE_WRITE_FAILED_EVENT, type StorageWriteFailedDetail } from "@/lib/storage-cache";
import { StorageGate } from "@/components/storage-gate";
import { useRouter } from "next/navigation";
import { PLAN_REQUIRED_EVENT } from "@/lib/api";
import { FocusProvider, useFocus } from "@/lib/focus-context";
import TutorialContext, { useTutorialContext } from "@/lib/tutorial-context";
import dynamic from "next/dynamic";
import { isTutorialCompleted } from "@/components/tutorial-trigger";

// First-visit only: the overlay and its illustrations load when it opens.
const TutorialOverlay = dynamic(
  () => import("@/components/tutorial-overlay").then((m) => {
    function DefaultTutorial(props: { onComplete: () => void }) {
      return <m.TutorialOverlay steps={m.DEFAULT_TUTORIAL_STEPS} {...props} />;
    }
    return DefaultTutorial;
  }),
  { ssr: false },
);

// ─── Layout variants ──────────────────────────────────────────────────────

function NormalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-c-bg">
      <Sidebar />
      <div className="flex flex-1 flex-col min-w-0 h-screen overflow-hidden">
        <AppTopbar />
        <main id="main-content" className="min-w-0 flex-1 overflow-y-auto bg-c-bg p-4">
          {children}
        </main>
      </div>
      {/* Koi swim in the page's background, under every card and line of text. */}
      <KoiPond regionId="main-content" />
    </div>
  );
}

function FocusedLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col w-screen h-screen overflow-hidden bg-c-bg">
      <main className="flex-1 overflow-y-auto bg-c-bg">
        {children}
      </main>
    </div>
  );
}

function AppLayoutInner({ children }: { children: ReactNode }) {
  const { isFocused } = useFocus();
  const [showTutorial, setShowTutorial] = useState(false);

  // Show tutorial on first visit
  useEffect(() => {
    if (!isTutorialCompleted()) {
      // Small delay so the page renders first
      const timer = setTimeout(() => setShowTutorial(true), 500);
      return () => clearTimeout(timer);
    }
  }, []);

  const restartTutorial = useCallback(() => {
    setShowTutorial(true);
  }, []);

  const handleTutorialComplete = useCallback(() => {
    setShowTutorial(false);
  }, []);

  return (
    <TutorialContext.Provider value={{ restartTutorial }}>
      {isFocused ? (
        <FocusedLayout>{children}</FocusedLayout>
      ) : (
        <NormalLayout>{children}</NormalLayout>
      )}

      {showTutorial && (
        <TutorialOverlay
          onComplete={handleTutorialComplete}
        />
      )}
    </TutorialContext.Provider>
  );
}

/**
 * Toast text for a background save that failed. `queued`: the change waits
 * in this browser and is written on the next visit, so reloading is safe.
 */
export function storageWriteFailedMessage(queued: boolean): string {
  return queued
    ? "El navegador no dejó guardar el último cambio. Lo guardamos aparte y se completa la próxima vez que abras Studere. Si sigue pasando, exportá una copia desde la biblioteca."
    : "El navegador no dejó guardar el último cambio. Antes de cerrar o recargar esta pestaña, exportá una copia desde la biblioteca para no perderlo.";
}

/** One toast for any save that failed because the browser storage is full. */
function StorageFullNotice() {
  const toast = useToastContext();
  const router = useRouter();
  // Warn once per visit when the stored classes pass 80% of what the browser keeps.
  useEffect(() => {
    let active = true;
    const check = async () => {
      if (sessionStorage.getItem("studere.storage-warned")) return;
      const { ratio } = await measureStorageUsage();
      if (!active || ratio < STORAGE_WARN_RATIO) return;
      if (sessionStorage.getItem("studere.storage-warned")) return;
      sessionStorage.setItem("studere.storage-warned", "1");
      toast.warning(
        "Queda poco espacio",
        `Tus clases ocupan el ${Math.round(ratio * 100)}% de lo que guarda este navegador. Descargá las viejas y eliminálas para seguir guardando.`,
        12000,
        { label: "Ver biblioteca", onClick: () => router.push("/library") },
      );
    };
    const onUpdate = () => void check();
    onUpdate();
    window.addEventListener(SESSIONS_UPDATED_EVENT, onUpdate);
    return () => {
      active = false;
      window.removeEventListener(SESSIONS_UPDATED_EVENT, onUpdate);
    };
  }, [toast, router]);
  // The trial ended: say so once per attempt, with the way to subscribe.
  useEffect(() => {
    let last = 0;
    const onPlan = () => {
      if (Date.now() - last < 5000) return;
      last = Date.now();
      toast.warning(
        "Tu prueba terminó",
        "Tus clases guardadas siguen acá. Para usar la IA otra vez, suscribite.",
        12000,
        { label: "Ver planes", onClick: () => router.push("/billing") },
      );
    };
    window.addEventListener(PLAN_REQUIRED_EVENT, onPlan);
    return () => window.removeEventListener(PLAN_REQUIRED_EVENT, onPlan);
  }, [toast, router]);
  useEffect(() => {
    let last = 0;
    const onFull = () => {
      const now = Date.now();
      if (now - last < 5000) return;
      last = now;
      toast.error(
        "No se pudo guardar",
        "El almacenamiento del navegador está lleno. Exportá y eliminá sesiones viejas para seguir guardando.",
      );
    };
    window.addEventListener(STORAGE_FULL_EVENT, onFull);
    return () => window.removeEventListener(STORAGE_FULL_EVENT, onFull);
  }, [toast]);
  // A background write to the browser's database failed for another reason.
  useEffect(() => {
    let last = 0;
    const onFailed = (event: Event) => {
      const now = Date.now();
      if (now - last < 5000) return;
      last = now;
      const queued = (event as CustomEvent<StorageWriteFailedDetail | undefined>).detail?.queued ?? false;
      toast.error("No se pudo guardar", storageWriteFailedMessage(queued));
    };
    window.addEventListener(STORAGE_WRITE_FAILED_EVENT, onFailed);
    return () => window.removeEventListener(STORAGE_WRITE_FAILED_EVENT, onFailed);
  }, [toast]);
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <FocusProvider>
          <SkipLinks />
          <StorageFullNotice />
          <AppLayoutInner>
            <StorageGate>{children}</StorageGate>
          </AppLayoutInner>
        </FocusProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
