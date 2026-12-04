"use client";

import { useRef } from "react";
import { Calendar, Chrome, Cloud, MessageSquareShare, Workflow, type LucideIcon } from "lucide-react";
import { usePageEntrance } from "@/src/shared/hooks/useAnimations";
import { INTEGRATION_DEFINITIONS, type IntegrationCategory } from "@/lib/integrations";
import { PageHeader } from "@/src/shared/components/PageHeader";

/**
 * Integrations page: the catalogue of planned integrations from
 * {@link INTEGRATION_DEFINITIONS}. None is built yet, so every card reads
 * "Próximamente" and none offers a connect action.
 */

const CATEGORY_ICONS: Record<IntegrationCategory, LucideIcon> = {
  calendar: Calendar,
  files: Cloud,
  messaging: MessageSquareShare,
  extension: Chrome,
  automation: Workflow,
};

export function IntegrationsPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageEntrance(rootRef);

  // None of these is built yet. Each card says so plainly: no connect button
  // and no "connected" state that would claim a link that does not exist.
  return (
    <div ref={rootRef} className="space-y-4">
      <PageHeader
        title="Integraciones"
        description="Estamos construyendo conexiones con calendario, archivos, automatizaciones y canales compartidos. Ninguna está disponible todavía."
      />

      <div data-enter="content" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {INTEGRATION_DEFINITIONS.map((integration) => {
          const Icon = CATEGORY_ICONS[integration.category];
          return (
            <div key={integration.id} className="flex flex-col rounded-panel border border-c-border bg-c-surface p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-btn border border-c-border bg-c-surface-2 text-c-muted">
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <span className="inline-flex items-center rounded-full bg-c-surface-2 px-2.5 py-1 text-[10px] font-semibold text-c-muted">
                  Próximamente
                </span>
              </div>
              <h2 className="mt-3 text-[13px] font-semibold text-c-text">{integration.name}</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-c-muted">{integration.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
