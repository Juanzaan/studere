"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Maximize2, Minimize2, X } from "lucide-react";
import type { EChartsOption } from "echarts";
import type { MindMapNode, Concept } from "@/lib/types";

const ReactECharts = dynamic<any>(() => import("echarts-for-react"), { ssr: false });

// ── CSS variable resolver (theme-aware) ────────────────────────────────────

function cssVar(name: string): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

interface ChartColors {
  blue: string;
  teal: string;
  violet: string;
  amber: string;
  text: string;
  muted: string;
  border: string;
  surface: string;
}

function readColors(): ChartColors {
  return {
    blue: cssVar("--c-blue") || "#2c261f",
    teal: cssVar("--c-teal") || "#3f6b4a",
    violet: cssVar("--c-violet") || "#6f4a78",
    amber: cssVar("--c-amber") || "#8a590b",
    text: cssVar("--c-text") || "#1f1a15",
    muted: cssVar("--c-muted") || "#6e6357",
    border: cssVar("--c-border") || "#e1d7c7",
    surface: cssVar("--c-surface") || "#fbf8f2",
  };
}

/**
 * Node colours by category, from the theme tokens so they follow light/dark.
 * Index matches `category` on each node: 0 root, 1-4 the branch accents
 * (violet, blue, green, amber); key concepts use 2.
 */
const CATEGORY_COUNT = 5;
function categoryColors(c: ChartColors): string[] {
  return [c.blue, c.violet, c.amber, c.teal, c.amber];
}

// ── Tree → flat graph converter ───────────────────────────────────────────

/**
 * Flatten a {@link MindMapNode} tree + {@link Concept} array into
 * ECharts graph format: flat node list + edge list.
 *
 * The root node becomes the **central hub** (largest, boldest).
 * Each child node becomes a concept node connected to the root.
 * Each {@link Concept} from keyConcepts is also added as a node
 * (connected to root) with its description available on click.
 *
 * Edges connect:
 * - root → each child/concept
 * - sibling → sibling (if they share a parent in the tree)
 */
function treeToGraph(
  mindMap: MindMapNode,
  keyConcepts: Concept[],
): { nodes: any[]; links: any[] } {
  const nodes: any[] = [];
  const links: any[] = [];
  const addedIds = new Set<string>();
  /** Track nodes by normalised name so keyConcepts can attach
   *  descriptions to existing tree nodes instead of duplicating them. */
  const byName = new Map<string, any>();

  function norm(name: string) {
    return name.trim().toLowerCase();
  }

  // ── 1. Root node (central hub) ─────────────────────────────────
  const rootNode: any = {
    id: mindMap.id,
    name: mindMap.label,
    symbolSize: 48,
    category: 0,
    label: { show: true, position: "bottom", fontSize: 14, fontWeight: 700 },
    _accent: mindMap.accent,
  };
  nodes.push(rootNode);
  byName.set(norm(mindMap.label), rootNode);
  addedIds.add(mindMap.id);

  // ── 2. Walk tree children ──────────────────────────────────────
  function walk(node: MindMapNode, parentId: string) {
    if (!node.children) return;

    const childIds = node.children.map((c) => c.id);
    node.children.forEach((child) => {
      if (!addedIds.has(child.id)) {
        const catIndex = child.accent
          ? ["violet", "blue", "green", "amber"].indexOf(child.accent) + 1
          : 1;
        const cat = Math.max(0, Math.min(catIndex, CATEGORY_COUNT - 1));
        const childNode: any = {
          id: child.id,
          name: child.label,
          symbolSize: 32,
          category: cat,
          label: { show: true, position: "bottom", fontSize: 11, fontWeight: 500 },
          _accent: child.accent,
        };
        nodes.push(childNode);
        byName.set(norm(child.label), childNode);
        addedIds.add(child.id);
      }

      links.push({
        source: parentId,
        target: child.id,
        value: 1,
        lineStyle: { width: 1.5, curveness: 0.2 },
      });

      walk(child, child.id);
    });

    // Connect siblings
    for (let i = 0; i < childIds.length; i++) {
      for (let j = i + 1; j < childIds.length; j++) {
        links.push({
          source: childIds[i],
          target: childIds[j],
          value: 0.5,
          lineStyle: { width: 1, curveness: 0.4, opacity: 0.3 },
        });
      }
    }
  }

  walk(mindMap, mindMap.id);

  // ── 3. Add keyConcepts (deduplicated) ───────────────────────────
  keyConcepts.forEach((kc, i) => {
    const kcKey = norm(kc.term);
    const existing = byName.get(kcKey);

    if (existing) {
      // Node already in the tree — attach description so click tooltip works
      existing.description = kc.description;
      return;
    }

    // New node
    const kcId = `concept-${i}`;
    if (!addedIds.has(kcId)) {
      nodes.push({
        id: kcId,
        name: kc.term,
        description: kc.description,
        symbolSize: 28,
        category: 2,
        label: { show: true, position: "bottom", fontSize: 10, fontWeight: 400 },
      });
      byName.set(kcKey, nodes[nodes.length - 1]);
      addedIds.add(kcId);

      links.push({
        source: mindMap.id,
        target: kcId,
        value: 0.8,
        lineStyle: { width: 1, curveness: 0.3, opacity: 0.5 },
      });
    }
  });

  return { nodes, links };
}

// ── Props ─────────────────────────────────────────────────────────────────

export interface MindMapGraphProps {
  /** Root node of the mind map tree (from session AI generation). */
  mindMap: MindMapNode;
  /** Optional array of key concepts with descriptions. */
  keyConcepts?: Concept[];
}

/**
 * Force-directed concept graph powered by ECharts `series-graph`.
 *
 * Converts the AI-generated mind map tree + key concepts into an
 * interactive force-directed graph where:
 *
 * - The **central hub** is the session's main topic (largest node).
 * - **Child nodes** from the tree are spaced around the hub.
 * - **Key concepts** from the session content appear as additional nodes.
 * - **Sibling connections** show related concepts.
 *
 * Interactions:
 * - **Hover** a node → highlights it and its direct connections; dims others.
 * - **Click** a node → shows a tooltip with its description (if available).
 * - **Drag** a node → repositions it (force simulation continues).
 * - Fullscreen toggle via button in top-right corner.
 *
 * Theme-aware: colour variables are re-read when `dark`/`light` class toggles.
 */
export function MindMapGraph({ mindMap, keyConcepts = [] }: MindMapGraphProps) {
  // next/dynamic does not forward refs, so the instance comes from onChartReady.
  const [chart, setChart] = useState<{ resize: () => void } | null>(null);
  const [colors, setColors] = useState<ChartColors>(readColors);
  const [fullscreen, setFullscreen] = useState(false);
  const [clickedNodeName, setClickedNodeName] = useState<string | null>(null);

  // Sync colours on theme change
  useEffect(() => {
    const sync = () => setColors(readColors());
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    return () => observer.disconnect();
  }, []);

  // Convert tree → flat graph
  const { nodes, links } = useMemo(
    () => treeToGraph(mindMap, keyConcepts),
    [mindMap, keyConcepts],
  );

  // Clicked node info (tooltip)
  const clickedInfo = useMemo(() => {
    if (!clickedNodeName) return null;
    const concept = keyConcepts.find((kc) => kc.term === clickedNodeName);
    if (concept) return { title: concept.term, desc: concept.description };
    return { title: clickedNodeName, desc: null };
  }, [clickedNodeName, keyConcepts]);

  // Escape key exits fullscreen
  useEffect(() => {
    if (!fullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [fullscreen]);

  const toggleFullscreen = useCallback(() => setFullscreen((v) => !v), []);

  // ResizeObserver to keep chart size in sync with container
  useEffect(() => {
    if (!chart) return;
    const ro = new ResizeObserver(() => chart.resize());
    const target = document.getElementById("mindmap-container");
    if (target) ro.observe(target);
    return () => ro.disconnect();
  }, [chart]);

  // ── ECharts options (memoized) ─────────────────────────────────
  const option: EChartsOption = useMemo(
    () => ({
      tooltip: {
        trigger: "item" as const,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 10,
        padding: [10, 14],
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params: any) => {
          // Only show tooltip on nodes, never on edges (would show raw IDs)
          if (!params || !params.data || params.dataType !== "node") return "";
          // Escape HTML — content is AI/user-generated and ECharts injects
          // the formatter output via innerHTML (stored-XSS vector otherwise).
          const escapeHtml = (s: string) =>
            s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
          const name = escapeHtml(String(params.name || ""));
          const desc = escapeHtml(String(params.data.description || ""));
          let html = `<div style="font-weight:600;font-size:13px;margin-bottom:4px">${name}</div>`;
          if (desc) html += `<div style="font-size:11px;color:${colors.muted};line-height:1.5">${desc}</div>`;
          return html;
        },
      },
      series: [
        {
          type: "graph",
          layout: "force",
          center: ["50%", "50%"],
          force: {
            // Tighter than the default spread, so every node and its label
            // stays inside the frame at the first paint.
            repulsion: 320,
            edgeLength: [60, 140],
            layoutAnimation: false,
            friction: 0.65,
            gravity: 0.22,
          },
          roam: true,
          draggable: false,
          data: nodes,
          links: links,
          categories: [
            ...categoryColors(colors).map((color, i) => ({ name: ["Central", "Violeta", "Concepto", "Verde", "Ámbar"][i], itemStyle: { color } })),
          ],
          edgeSymbol: ["none", "none"],
          edgeLabel: { show: false },
          lineStyle: {
            color: "source",
            curveness: 0.2,
            opacity: 0.4,
            width: 1.5,
          },
          label: {
            show: true,
            position: "bottom",
            fontSize: 11,
            color: colors.text,
          },
          emphasis: {
            focus: "adjacency" as const,
            lineStyle: { width: 2.5, opacity: 0.8 },
            itemStyle: {
              shadowBlur: 2,
              shadowOffsetX: 0,
              shadowColor: "rgba(0,0,0,0.15)",
            },
          },
          blur: {
            opacity: 0.2,
            lineStyle: { opacity: 0.1 },
          },
          animationDuration: 800,
          animationEasing: "cubicOut",
        },
      ],
    }),
    [nodes, links, colors],
  );

  // ── Click handler ──────────────────────────────────────────────
  const onEvents = useMemo(
    () => ({
      click: (params: any) => {
        if (params?.data?.name) {
          setClickedNodeName(params.data.name);
        }
      },
    }),
    [],
  );

  const canvas = (
    <div
      id="mindmap-container"
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-c-bg"
          : "relative flex h-[max(420px,calc(100dvh-340px))] w-full flex-col overflow-hidden rounded-panel border border-c-border bg-c-surface"
      }
    >
      {/* Click info bar */}
      {clickedInfo && (
        <div
          className="relative z-10 mx-3 mt-3 flex items-start gap-3 rounded-card border border-c-blue-border bg-c-blue-soft px-4 py-3 text-left"
          style={{ maxWidth: "calc(100% - 24px)" }}
        >
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-c-blue">{clickedInfo.title}</p>
            {clickedInfo.desc && (
              <p className="mt-1 text-[11px] leading-relaxed text-c-muted">{clickedInfo.desc}</p>
            )}
          </div>
          <button
            onClick={() => setClickedNodeName(null)}
            className="shrink-0 rounded-btn p-1 text-c-muted transition hover:bg-c-surface-2"
            aria-label="Cerrar detalle"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ECharts graph */}
      <div className="flex-1 min-h-0">
        <ReactECharts
          onChartReady={setChart}
          option={option}
          style={{ height: "100%", width: "100%" }}
          onEvents={onEvents}
          notMerge
          lazyUpdate
        />
      </div>

      {/* Fullscreen toggle */}
      <button
        onClick={toggleFullscreen}
        className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-btn border border-c-border bg-c-surface text-c-muted transition hover:bg-c-surface-2"
        aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
      >
        {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>

      {fullscreen && (
        <button
          onClick={toggleFullscreen}
          className="absolute left-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-btn border border-c-border bg-c-surface text-c-muted transition hover:bg-c-surface-2"
          aria-label="Cerrar"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  // Empty state
  if (!mindMap || !mindMap.label) {
    return (
      <div className="flex h-[450px] items-center justify-center rounded-panel border border-c-border bg-c-surface">
        <p className="text-[12px] text-c-muted">No hay mapa conceptual disponible.</p>
      </div>
    );
  }

  return canvas;
}
