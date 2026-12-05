"use client";

import { useEffect, useState, type ComponentType } from "react";

type MdProps = { children: string; className?: string; compact?: boolean };

// The renderer pulls in KaTeX and highlight.js, so it stays out of the first
// bundle. One shared promise: every LazyMd on the page waits for the same chunk.
let Loaded: ComponentType<MdProps> | null = null;
let pending: Promise<void> | null = null;
function load() {
  pending ??= import("@/components/md-renderer").then(
    (m) => {
      Loaded = m.default;
    },
    (error) => {
      // Forget a failed load (offline moment, chunk gone after a deploy) so
      // the next panel that mounts tries again instead of staying plain.
      pending = null;
      throw error;
    },
  );
  return pending;
}

/**
 * Markdown, loaded lazily. Until the renderer arrives it shows the same text
 * laid out the way the renderer will lay it out (headings, paragraphs, list
 * items, same sizes and margins), so the panel keeps its height instead of
 * growing from a one-line "Cargando…" and pushing everything below it.
 */
export default function LazyMd(props: MdProps) {
  const [Md, setMd] = useState<ComponentType<MdProps> | null>(() => Loaded);

  useEffect(() => {
    if (Md) return;
    let alive = true;
    load().then(
      () => alive && setMd(() => Loaded),
      () => {
        // Keep the plain layout; a later mount retries the load.
      },
    );
    return () => {
      alive = false;
    };
  }, [Md]);

  return Md ? <Md {...props} /> : <PlainMarkdown {...props} />;
}

const strip = (line: string) =>
  line
    .replace(/\*\*|__|`|\$/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .trim();

function PlainMarkdown({ children, className = "", compact = false }: MdProps) {
  const base = compact ? "" : "text-[14px] leading-[1.7] text-c-text";
  const blocks = (children || "").split(/\n{2,}/).filter((b) => b.trim());
  return (
    <div className={`stude-markdown ${base} ${className}`}>
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim());
        const first = lines[0] ?? "";
        if (/^#\s/.test(first)) return <h1 key={i} className="mb-3 mt-6 font-serif text-[1.45em] font-medium leading-tight first:mt-0">{strip(first.slice(2))}</h1>;
        if (/^##\s/.test(first)) return <h2 key={i} className="mb-2 mt-6 font-serif text-[1.25em] font-medium leading-snug first:mt-0">{strip(first.slice(3))}</h2>;
        if (/^###\s/.test(first)) return <h3 key={i} className="mb-1.5 mt-4 text-[1.05em] font-semibold first:mt-0">{strip(first.slice(4))}</h3>;
        if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l)))
          return (
            <ul key={i} className="mb-3 ml-5 list-disc space-y-1 last:mb-0">
              {lines.map((l, j) => <li key={j} className="pl-0.5">{strip(l.replace(/^\s*([-*]|\d+\.)\s/, ""))}</li>)}
            </ul>
          );
        if (first.startsWith(">")) return <p key={i} className="my-4 rounded-card border border-transparent p-4">{strip(lines.map((l) => l.replace(/^>\s?/, "")).join(" "))}</p>;
        return <p key={i} className="mb-3 last:mb-0">{strip(lines.join(" "))}</p>;
      })}
    </div>
  );
}
