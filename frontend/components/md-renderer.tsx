"use client";

import { type ComponentPropsWithoutRef } from "react";
import "katex/dist/katex.min.css";
import "highlight.js/styles/github-dark.css";
import ReactMarkdown from "react-markdown";
import { SEEK_EVENT, type SeekDetail } from "@/lib/transcript-excerpt";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import {
  AlertTriangle,
  Info,
  Lightbulb,
  GraduationCap,
} from "lucide-react";

/**
 * Full-featured Markdown renderer with KaTeX math, GitHub Flavored Markdown,
 * code syntax highlighting, and custom callout boxes.
 *
 * Supported callouts (via `> **label:** text` syntax):
 * - `> **Tip:**` / `> **Consejo:**` → emerald callout with Lightbulb icon
 * - `> **Warning:**` / `> **Atención:**` → amber callout with AlertTriangle
 * - `> **Important:**` / `> **Importante:**` → blue callout with Info icon
 * - `> **Exam:**` / `> **Examen:**` → violet callout with GraduationCap icon
 *
 * Uses react-markdown with remark-math, remark-gfm, rehype-katex, rehype-highlight.
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Recursively extract plain text from a React node tree. */
function extractText(node: React.ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && "props" in node)
    return extractText((node as any).props.children);
  return "";
}

const CALLOUT_COLORS: Record<string, {
  border: string; bg: string; text: string; icon: string;
}> = {
  emerald: { border: "border-c-teal-border", bg: "bg-c-teal-soft", text: "text-c-text", icon: "text-c-teal" },
  amber: { border: "border-c-amber-border", bg: "bg-c-amber-soft", text: "text-c-text", icon: "text-c-amber" },
  blue: { border: "border-c-blue-border", bg: "bg-c-blue-soft", text: "text-c-text", icon: "text-c-amber" },
  violet: { border: "border-c-violet-border", bg: "bg-c-violet-soft", text: "text-c-text", icon: "text-c-violet" },
  red: { border: "border-c-red-border", bg: "bg-c-red-soft", text: "text-c-text", icon: "text-c-red" },
};

function Callout({
  icon,
  color,
  label,
  children,
}: {
  icon: React.ReactNode;
  color: keyof typeof CALLOUT_COLORS;
  label: string;
  children: React.ReactNode;
}) {
  const c = CALLOUT_COLORS[color] ?? CALLOUT_COLORS.violet;
  return (
    <div className={`my-4 flex gap-3 rounded-card border ${c.border} ${c.bg} p-4`}>
      <div className={`mt-0.5 shrink-0 ${c.icon}`}>{icon}</div>
      <div className={`${c.text} [&_p]:mb-0`}>
        <span className="font-bold">{label}:</span> {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Markdown renderer — full markdown with KaTeX, GFM tables, code highlight,
// and custom callout boxes (> **Tip:**, > **Warning:**, etc.)
// ---------------------------------------------------------------------------
export default function Md({
  children,
  className = "",
  compact = false,
}: {
  children: string;
  className?: string;
  /** Inherit size and color from the parent (sidebars, cards) instead of the reading style. */
  compact?: boolean;
}) {
  const base = compact ? "" : "text-[14px] leading-[1.7] text-c-text";
  return (
    <div className={`stude-markdown ${base} ${className}`}>
    <ReactMarkdown
      remarkPlugins={[remarkMath, remarkGfm]}
      rehypePlugins={[rehypeKatex, rehypeHighlight]}
      components={{
        blockquote: ({
          children: inner,
          ...props
        }: ComponentPropsWithoutRef<"blockquote">) => {
          const text = extractText(inner);
          const lower = text.toLowerCase();
          if (lower.startsWith("tip:") || lower.startsWith("consejo:")) {
            return (
              <Callout icon={<Lightbulb className="h-4 w-4" />} color="emerald" label="Consejo">
                {inner}
              </Callout>
            );
          }
          if (lower.startsWith("warning:") || lower.startsWith("atención:") || lower.startsWith("atencion:")) {
            return (
              <Callout icon={<AlertTriangle className="h-4 w-4" />} color="amber" label="Atención">
                {inner}
              </Callout>
            );
          }
          if (lower.startsWith("important:") || lower.startsWith("importante:")) {
            return (
              <Callout icon={<Info className="h-4 w-4" />} color="blue" label="Importante">
                {inner}
              </Callout>
            );
          }
          if (lower.startsWith("exam:") || lower.startsWith("examen:")) {
            return (
              <Callout icon={<GraduationCap className="h-4 w-4" />} color="violet" label="Para el examen">
                {inner}
              </Callout>
            );
          }
          return (
            <blockquote className="my-3 border-l-2 border-c-border pl-4 italic text-c-muted" {...props}>
              {inner}
            </blockquote>
          );
        },
        table: ({ children: inner, ...props }: ComponentPropsWithoutRef<"table">) => (
          <div className="my-4 overflow-x-auto rounded-card border border-c-border">
            <table className="w-full text-[0.93em]" {...props}>{inner}</table>
          </div>
        ),
        thead: ({ children: inner, ...props }: ComponentPropsWithoutRef<"thead">) => (
          <thead className="bg-c-surface-2 font-mono text-[11px] uppercase tracking-[0.06em] text-c-muted" {...props}>{inner}</thead>
        ),
        th: ({ children: inner, ...props }: ComponentPropsWithoutRef<"th">) => (
          <th className="px-4 py-2.5 text-left" {...props}>{inner}</th>
        ),
        td: ({ children: inner, ...props }: ComponentPropsWithoutRef<"td">) => (
          <td className="border-t border-c-border px-4 py-2.5" {...props}>{inner}</td>
        ),
        code: ({
          className: cn,
          children: inner,
          ...props
        }: ComponentPropsWithoutRef<"code"> & { inline?: boolean }) => {
          const isBlock = cn?.startsWith("hljs") || cn?.startsWith("language-");
          if (isBlock) {
            return (
              <code className={`${cn} rounded-card bg-[#1f1a15]! text-[13px]!`} {...props}>
                {inner}
              </code>
            );
          }
          return (
            <code className="rounded-[4px] bg-c-surface-2 px-1.5 py-0.5 font-mono text-[0.86em] text-c-text" {...props}>
              {inner}
            </code>
          );
        },
        pre: ({ children: inner, ...props }: ComponentPropsWithoutRef<"pre">) => (
          <pre className="my-4 overflow-x-auto rounded-card bg-[#1f1a15] p-4 text-[13px]" {...props}>{inner}</pre>
        ),
        h1: ({ children: inner, ...props }: ComponentPropsWithoutRef<"h1">) => (
          <h1 className="mb-3 mt-6 font-serif text-[1.45em] font-medium leading-tight text-c-text first:mt-0" {...props}>{inner}</h1>
        ),
        h2: ({ children: inner, ...props }: ComponentPropsWithoutRef<"h2">) => (
          <h2 className="mb-2 mt-6 font-serif text-[1.25em] font-medium leading-snug text-c-text first:mt-0" {...props}>{inner}</h2>
        ),
        h3: ({ children: inner, ...props }: ComponentPropsWithoutRef<"h3">) => (
          <h3 className="mb-1.5 mt-4 text-[1.05em] font-semibold text-c-text first:mt-0" {...props}>{inner}</h3>
        ),
        p: ({ children: inner, ...props }: ComponentPropsWithoutRef<"p">) => (
          <p className="mb-3 last:mb-0" {...props}>{inner}</p>
        ),
        ul: ({ children: inner, ...props }: ComponentPropsWithoutRef<"ul">) => (
          <ul className="mb-3 ml-5 list-disc space-y-1 marker:text-c-muted last:mb-0" {...props}>{inner}</ul>
        ),
        ol: ({ children: inner, ...props }: ComponentPropsWithoutRef<"ol">) => (
          <ol className="mb-3 ml-5 list-decimal space-y-1 marker:text-c-muted last:mb-0" {...props}>{inner}</ol>
        ),
        li: ({ children: inner, ...props }: ComponentPropsWithoutRef<"li">) => (
          <li className="pl-0.5" {...props}>{inner}</li>
        ),
        hr: () => <hr className="my-5 border-c-border" />,
        a: ({ children: inner, href, ...props }: ComponentPropsWithoutRef<"a">) => {
          // "#t=<seconds>": a minute of the class (see linkMinuteCitations).
          const seek = href && /^#t=(\d+)$/.exec(href);
          if (seek) {
            const seconds = Number(seek[1]);
            return (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent<SeekDetail>(SEEK_EVENT, { detail: { seconds } }))}
                aria-label={`Ir al minuto ${String(inner)} de la clase`}
                className="mx-0.5 inline-flex items-baseline rounded-pill border border-c-blue-border bg-c-blue-soft px-1.5 font-mono text-[10.5px] font-semibold leading-[1.6] text-c-text tabular-nums transition-colors hover:bg-c-blue hover:text-c-surface focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-c-ring active:scale-[0.97]"
              >
                {inner}
              </button>
            );
          }
          // Sanitize href — content is AI/user-generated. Only allow safe
          // schemes (http/https/mailto/#/relative); javascript: etc. drops the link.
          let safeHref = href;
          if (safeHref) {
            const trimmed = safeHref.trim().toLowerCase();
            const allowed =
              trimmed.startsWith("http://") ||
              trimmed.startsWith("https://") ||
              trimmed.startsWith("mailto:") ||
              trimmed.startsWith("#") ||
              trimmed.startsWith("/");
            if (!allowed) safeHref = undefined;
          }
          return (
            <a
              className="font-medium text-c-text underline decoration-c-amber decoration-2 underline-offset-2 hover:decoration-c-text"
              {...props}
              href={safeHref}
            >
              {inner}
            </a>
          );
        },
      }}
    >
      {children}
    </ReactMarkdown>
    </div>
  );
}
