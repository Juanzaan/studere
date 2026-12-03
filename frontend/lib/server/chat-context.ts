const MAX_CONTEXT_LENGTH = 8000;

export type SessionContext = {
  title?: unknown;
  course?: unknown;
  summary?: unknown;
  concepts?: unknown;
  transcriptSnippet?: unknown;
};

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

export function buildContextBlock(ctx: SessionContext | undefined): string {
  if (!ctx || typeof ctx !== "object") return "";
  const parts: string[] = [];
  const title = str(ctx.title, 200);
  const course = str(ctx.course, 200);
  const summary = str(ctx.summary, 3000);
  const snippet = str(ctx.transcriptSnippet, 2000);
  if (title) parts.push(`Session: "${title}"`);
  if (course) parts.push(`Course: ${course}`);
  if (summary) parts.push(`Summary:\n${summary}`);
  if (Array.isArray(ctx.concepts) && ctx.concepts.length > 0) {
    const lines = ctx.concepts
      .slice(0, 10)
      .filter((c): c is { term: string; description: string } => typeof c?.term === "string")
      .map((c) => `- ${c.term.slice(0, 120)}: ${str(c.description, 400)}`);
    if (lines.length) parts.push(`Key Concepts:\n${lines.join("\n")}`);
  }
  if (snippet) parts.push(`Transcript excerpt:\n${snippet}`);
  return parts.join("\n\n").slice(0, MAX_CONTEXT_LENGTH);
}
