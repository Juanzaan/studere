"use client";

import {
  IconFlashcards,
  IconInsights,
  IconMindMap,
  IconNotes,
  IconQuiz,
  IconSummary,
  IconTasks,
} from "@/components/brand/icons";

const FOCUS_PANELS = ["summary", "quiz", "flashcards", "mindmap", "tasks", "insights", "notes"] as const;
export type FocusPanel = (typeof FOCUS_PANELS)[number];

const FOCUS_LABELS: Record<FocusPanel, string> = {
  summary: "Resumen IA",
  quiz: "Quiz",
  flashcards: "Flashcards",
  mindmap: "Mapa Mental",
  tasks: "Tareas",
  insights: "Insights",
  notes: "Mis Notas",
};

const FOCUS_ICONS: Record<FocusPanel, typeof IconSummary> = {
  summary: IconSummary,
  quiz: IconQuiz,
  flashcards: IconFlashcards,
  mindmap: IconMindMap,
  tasks: IconTasks,
  insights: IconInsights,
  notes: IconNotes,
};

interface FocusPanelSwitcherProps {
  activePanel: FocusPanel;
  onPanelChange: (panel: FocusPanel) => void;
}

export function FocusPanelSwitcher({ activePanel, onPanelChange }: FocusPanelSwitcherProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {FOCUS_PANELS.map((panel) => {
        const Icon = FOCUS_ICONS[panel];
        return (
          <button
            key={panel}
            onClick={() => onPanelChange(panel)}
            aria-pressed={activePanel === panel}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring focus-visible:ring-offset-1 ${
              activePanel === panel
                ? "bg-c-blue-soft text-c-blue"
                : "bg-c-surface-2 text-c-muted hover:bg-c-border"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {FOCUS_LABELS[panel]}
          </button>
        );
      })}
    </div>
  );
}
