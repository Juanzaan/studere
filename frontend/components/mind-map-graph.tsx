"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
import type { MindMapNode, Concept } from "@/lib/types";

/*
 * A mind map drawn as a tidy tree, not a physics simulation:
 *
 * - the topic sits in the middle and its main branches are split left and
 *   right, balanced by how many leaves each side carries;
 * - every main branch has its own colour and its sub-branches inherit it,
 *   so each group reads as one thing;
 * - first-level branches taper from thick at the centre to thin at the
 *   label; deeper branches are thin curves;
 * - labels sit on their branch (the line underlines the text), and the
 *   vertical space of every branch comes from the number of leaves below
 *   it, so labels cannot collide;
 * - no sibling or concept cross-links: each idea connects to exactly one
 *   parent, on the side it belongs to.
 *
 * Positions are computed once from text measurements; the SVG is drawn at
 * 1:1 so text stays legible, and scrolls when the map is larger than its box.
 */

// ── Palette (theme tokens, so light/dark follow automatically) ───────────

const BRANCH_COLORS = ["var(--c-teal)", "var(--c-violet)", "var(--c-amber)", "var(--c-red)", "var(--c-blue)"];

// ── Geometry constants ───────────────────────────────────────────────────

const ROW = 20; // line height of a label line
const LEAF_GAP = 14; // vertical air between two leaves
const GROUP_GAP = 18; // extra air between two main branches
const LEVEL_GAP = 44; // horizontal run of a connecting curve
const ROOT_GAP = 56; // run from the topic to a main branch
const PAD_X = 10; // label padding inside its underline
const MAX_CHARS = 26; // wrap labels longer than this
const MARGIN = 32;

type Side = 1 | -1;

type Placed = {
  id: string;
  label: string;
  lines: string[];
  depth: number;
  side: Side;
  color: string;
  /** Start of the underline (where the incoming curve lands). */
  x0: number;
  /** End of the underline (where outgoing curves leave). */
  x1: number;
  /** y of the underline. */
  y: number;
  parentId: string | null;
  description?: string;
};

// ── Text measurement ─────────────────────────────────────────────────────

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string, font: string): number {
  if (typeof document === "undefined") return text.length * 7;
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 7;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

function wrap(label: string): string[] {
  const words = label.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && (line + " " + w).length > MAX_CHARS) {
      lines.push(line);
      line = w;
    } else {
      line = line ? line + " " + w : w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [label];
}

function fontFor(depth: number, family: string) {
  return depth === 1 ? `600 13px ${family}` : `400 12px ${family}`;
}

// ── Concept descriptions attached to matching nodes ──────────────────────

function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/(es|s)$/, "");
}

// ── Layout ───────────────────────────────────────────────────────────────

function leafCount(n: MindMapNode): number {
  return n.children?.length ? n.children.reduce((s, c) => s + leafCount(c), 0) : 1;
}

function nodeHeight(n: MindMapNode): number {
  return wrap(n.label).length * ROW;
}

/** Height a subtree needs: its leaves stacked with air between them. */
function subtreeHeight(n: MindMapNode): number {
  if (!n.children?.length) return nodeHeight(n);
  const kids = n.children.map(subtreeHeight);
  return Math.max(nodeHeight(n), kids.reduce((a, b) => a + b, 0) + LEAF_GAP * (kids.length - 1));
}

function layout(root: MindMapNode, family: string, descriptions: Map<string, string>) {
  const placed: Placed[] = [];
  const rootFont = `600 15px ${family}`;
  const rootLines = wrap(root.label);
  const rootW = Math.max(...rootLines.map((l) => textWidth(l, rootFont))) + 32;
  const rootH = rootLines.length * 20 + 20;

  const branches = root.children ?? [];
  // Balance: fill the right side (top to bottom) until it holds about half
  // of the leaves, the rest goes on the left.
  const total = branches.reduce((s, b) => s + leafCount(b), 0);
  let acc = 0;
  let split = branches.length;
  for (let i = 0; i < branches.length; i++) {
    if (acc >= total / 2 && i > 0) { split = i; break; }
    acc += leafCount(branches[i]);
  }
  if (branches.length > 1 && split === branches.length) split = branches.length - 1;
  const sides: [MindMapNode[], Side][] = [[branches.slice(0, split), 1], [branches.slice(split), -1]];

  function place(n: MindMapNode, depth: number, side: Side, color: string, startX: number, top: number, parentId: string): number {
    const lines = wrap(n.label);
    const font = fontFor(depth, family);
    const w = Math.max(...lines.map((l) => textWidth(l, font))) + PAD_X * 2;
    const h = subtreeHeight(n);
    const x0 = startX;
    const x1 = startX + side * w;
    // Children first, so the parent sits at the middle of what it spans.
    const childYs: number[] = [];
    if (n.children?.length) {
      const kidsH = n.children.reduce((s, c) => s + subtreeHeight(c), 0) + LEAF_GAP * (n.children.length - 1);
      let cursor = top + (h - kidsH) / 2;
      for (const c of n.children) {
        childYs.push(place(c, depth + 1, side, color, x1 + side * LEVEL_GAP, cursor, n.id));
        cursor += subtreeHeight(c) + LEAF_GAP;
      }
    }
    const ownH = lines.length * ROW;
    const y = childYs.length ? (childYs[0] + childYs[childYs.length - 1]) / 2 : top + ownH;
    placed.push({
      id: n.id,
      label: n.label,
      lines,
      depth,
      side,
      color,
      x0,
      x1,
      y,
      parentId,
      description: descriptions.get(norm(n.label)),
    });
    return y;
  }

  let colorIndex = 0;
  for (const [list, side] of sides) {
    const heights = list.map(subtreeHeight);
    const sideH = heights.reduce((a, b) => a + b, 0) + GROUP_GAP * Math.max(list.length - 1, 0);
    let cursor = -sideH / 2;
    list.forEach((b, i) => {
      const color = BRANCH_COLORS[colorIndex++ % BRANCH_COLORS.length];
      place(b, 1, side, color, side * (rootW / 2 + ROOT_GAP), cursor, root.id);
      cursor += heights[i] + GROUP_GAP;
    });
  }

  // Bounds
  let minX = -rootW / 2, maxX = rootW / 2, minY = -rootH / 2, maxY = rootH / 2;
  for (const p of placed) {
    minX = Math.min(minX, p.x0, p.x1);
    maxX = Math.max(maxX, p.x0, p.x1);
    minY = Math.min(minY, p.y - p.lines.length * ROW - 4);
    maxY = Math.max(maxY, p.y + 4);
  }

  return {
    placed,
    root: { id: root.id, lines: rootLines, w: rootW, h: rootH, description: descriptions.get(norm(root.label)) },
    box: { x: minX - MARGIN, y: minY - MARGIN, w: maxX - minX + MARGIN * 2, h: maxY - minY + MARGIN * 2 },
  };
}

/** Curve from a parent's anchor to a child's underline start. */
function curve(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
}

/** First-level branch: a filled shape, thick at the topic, thin at the label. */
function taper(x1: number, y1: number, x2: number, y2: number, w1 = 7, w2 = 2) {
  const mx = (x1 + x2) / 2;
  const a = w1 / 2, b = w2 / 2;
  return [
    `M${x1},${y1 - a}`,
    `C${mx},${y1 - a} ${mx},${y2 - b} ${x2},${y2 - b}`,
    `L${x2},${y2 + b}`,
    `C${mx},${y2 + b} ${mx},${y1 + a} ${x1},${y1 + a}`,
    "Z",
  ].join(" ");
}

// ── Component ────────────────────────────────────────────────────────────

export interface MindMapGraphProps {
  /** Root node of the mind map tree (from session AI generation). */
  mindMap: MindMapNode;
  /** Key concepts; their descriptions show when the matching node is clicked. */
  keyConcepts?: Concept[];
}

export function MindMapGraph({ mindMap, keyConcepts = [] }: MindMapGraphProps) {
  const [fullscreen, setFullscreen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);

  // Measure with the font the page actually renders, once it is loaded.
  useEffect(() => {
    let alive = true;
    const read = () => alive && setFamily(getComputedStyle(document.body).fontFamily || "sans-serif");
    if (document.fonts?.ready) document.fonts.ready.then(read);
    else read();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFullscreen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  // A tree with no branches still makes a map: the key concepts become them.
  const tree = useMemo<MindMapNode>(() => {
    if (mindMap?.children?.length || !keyConcepts.length) return mindMap;
    return { ...mindMap, children: keyConcepts.map((c, i) => ({ id: `kc-${i}`, label: c.term })) };
  }, [mindMap, keyConcepts]);

  const descriptions = useMemo(() => {
    const m = new Map<string, string>();
    keyConcepts.forEach((c) => c.description && m.set(norm(c.term), c.description));
    return m;
  }, [keyConcepts]);

  const map = useMemo(
    () => (family && tree?.label ? layout(tree, family, descriptions) : null),
    [tree, family, descriptions],
  );

  const byId = useMemo(() => new Map(map?.placed.map((p) => [p.id, p]) ?? []), [map]);

  // Hovering a node keeps its path to the topic and its own sub-branches lit.
  const lit = useMemo(() => {
    if (!hovered || !map) return null;
    const ids = new Set<string>([map.root.id, hovered]);
    let cur = byId.get(hovered);
    while (cur?.parentId) { ids.add(cur.parentId); cur = byId.get(cur.parentId); }
    const addKids = (id: string) => map.placed.forEach((p) => { if (p.parentId === id) { ids.add(p.id); addKids(p.id); } });
    addKids(hovered);
    return ids;
  }, [hovered, map, byId]);

  // On a narrow screen the map is wider than its frame: start with the topic in view.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !map) return;
    el.scrollLeft = Math.max(0, -map.box.x - el.clientWidth / 2);
    el.scrollTop = Math.max(0, -map.box.y - el.clientHeight / 2);
  }, [map, fullscreen]);

  const toggleFullscreen = useCallback(() => setFullscreen((v) => !v), []);

  if (!mindMap || !mindMap.label) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-panel border border-c-border bg-c-surface">
        <p className="text-[12px] text-c-muted">No hay mapa conceptual disponible.</p>
      </div>
    );
  }

  const selectedInfo = selected
    ? selected === map?.root.id
      ? { title: mindMap.label, desc: map?.root.description }
      : (() => { const p = byId.get(selected); return p ? { title: p.label, desc: p.description } : null; })()
    : null;

  const dim = (id: string) => (lit && !lit.has(id) ? 0.25 : 1);

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-c-bg"
          : "relative flex h-[max(420px,calc(100dvh-340px))] w-full flex-col overflow-hidden rounded-panel border border-c-border bg-c-surface"
      }
    >
      {selectedInfo && (
        <div className="absolute left-3 top-3 z-10 flex max-w-[min(420px,calc(100%-72px))] items-start gap-3 rounded-card border border-c-border bg-c-surface px-4 py-3 text-left shadow-sm">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-c-text">{selectedInfo.title}</p>
            <p className="mt-1 text-[11px] leading-relaxed text-c-muted">
              {selectedInfo.desc ?? "Sin descripción para este concepto."}
            </p>
          </div>
          <button
            onClick={() => setSelected(null)}
            className="shrink-0 rounded-btn p-1 text-c-muted transition-colors hover:bg-c-surface-2"
            aria-label="Cerrar detalle"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div ref={scroller} className="flex min-h-0 flex-1 overflow-auto">
        {map && (
          <svg
            role="img"
            aria-label={`Mapa mental: ${mindMap.label}`}
            width={map.box.w}
            height={map.box.h}
            viewBox={`${map.box.x} ${map.box.y} ${map.box.w} ${map.box.h}`}
            className="m-auto shrink-0"
            onClick={() => setSelected(null)}
          >
            {/* Branches under the labels */}
            <g fill="none" strokeLinecap="round">
              {map.placed.map((p) => {
                const parent = p.parentId ? byId.get(p.parentId) : null;
                const fromX = parent ? parent.x1 : p.side * (map.root.w / 2 - 2);
                const fromY = parent ? parent.y : 0;
                const style = { opacity: dim(p.id), transition: "opacity 150ms cubic-bezier(0.23, 1, 0.32, 1)" };
                return (
                  <g key={`b-${p.id}`} style={style}>
                    {p.depth === 1 ? (
                      <path d={taper(fromX, fromY, p.x0, p.y)} style={{ fill: p.color }} />
                    ) : (
                      <path d={curve(fromX, fromY, p.x0, p.y)} style={{ stroke: p.color }} strokeWidth={1.5} />
                    )}
                    {/* The underline continues the branch under the label */}
                    <path d={`M${p.x0},${p.y} L${p.x1},${p.y}`} style={{ stroke: p.color }} strokeWidth={p.depth === 1 ? 2 : 1.5} />
                  </g>
                );
              })}
            </g>

            {/* Labels */}
            {map.placed.map((p) => {
              const anchorX = p.side === 1 ? p.x0 + PAD_X : p.x0 - PAD_X;
              const isSel = selected === p.id;
              return (
                <g
                  key={`l-${p.id}`}
                  role="button"
                  tabIndex={0}
                  aria-label={p.description ? `${p.label}: ver descripción` : p.label}
                  className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-[var(--c-ring)]"
                  style={{ opacity: dim(p.id), transition: "opacity 150ms cubic-bezier(0.23, 1, 0.32, 1)" }}
                  onMouseEnter={() => setHovered(p.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(p.id)}
                  onBlur={() => setHovered(null)}
                  onClick={(e) => { e.stopPropagation(); setSelected(isSel ? null : p.id); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(isSel ? null : p.id); } }}
                >
                  {/* Hit area and focus ring */}
                  <rect
                    x={Math.min(p.x0, p.x1) - 2}
                    y={p.y - p.lines.length * ROW - 4}
                    width={Math.abs(p.x1 - p.x0) + 4}
                    height={p.lines.length * ROW + 8}
                    rx={6}
                    fill="transparent"
                    stroke={isSel ? p.color : "transparent"}
                    strokeWidth={1.5}
                  />
                  <text
                    x={anchorX}
                    textAnchor={p.side === 1 ? "start" : "end"}
                    style={{ fill: "var(--c-text)", font: p.depth === 1 ? `600 13px ${family}` : `400 12px ${family}` }}
                  >
                    {p.lines.map((line, i) => (
                      <tspan key={i} x={anchorX} y={p.y - 6 - (p.lines.length - 1 - i) * ROW}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                  {p.description && (
                    <circle cx={p.x1} cy={p.y} r={2.5} style={{ fill: p.color }} />
                  )}
                </g>
              );
            })}

            {/* The topic */}
            <g
              role="button"
              tabIndex={0}
              aria-label={mindMap.label}
              className="cursor-pointer outline-none"
              onClick={(e) => { e.stopPropagation(); setSelected(selected === map.root.id ? null : map.root.id); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(map.root.id); } }}
            >
              <rect
                x={-map.root.w / 2}
                y={-map.root.h / 2}
                width={map.root.w}
                height={map.root.h}
                rx={12}
                style={{ fill: "var(--c-text)" }}
              />
              <text textAnchor="middle" style={{ fill: "var(--c-surface)", font: `600 15px ${family}` }}>
                {map.root.lines.map((line, i) => (
                  <tspan key={i} x={0} y={-((map.root.lines.length - 1) * 20) / 2 + i * 20 + 5}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          </svg>
        )}
      </div>

      {/* Outline for screen readers: the same tree as nested lists */}
      <ul className="sr-only">
        {(function outline(n: MindMapNode): ReactNode {
          return (
            <li key={n.id}>
              {n.label}
              {n.children?.length ? <ul>{n.children.map(outline)}</ul> : null}
            </li>
          );
        })(tree)}
      </ul>

      <button
        onClick={toggleFullscreen}
        className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-btn border border-c-border bg-c-surface text-c-muted transition-colors hover:bg-c-surface-2"
        aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
      >
        {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>
    </div>
  );
}
