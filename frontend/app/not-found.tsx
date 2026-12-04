import Link from "next/link";

/**
 * 404 in the app's own paper-and-ink look: a plain page, no client JS.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-c-bg px-6 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-c-muted">Error 404</p>
      <h1 className="mt-3 font-serif text-[clamp(28px,5vw,44px)] font-medium leading-tight text-c-text">
        Esta página no está en tus apuntes
      </h1>
      <p className="mt-3 max-w-md text-[14px] leading-relaxed text-c-muted">
        El enlace puede estar mal escrito o la página ya no existe.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-btn bg-c-text px-5 text-[13px] font-semibold text-c-surface transition-transform active:scale-[0.97]"
        >
          Volver al inicio
        </Link>
        <Link
          href="/library"
          className="inline-flex h-10 items-center rounded-btn border border-c-border px-5 text-[13px] font-semibold text-c-text transition-colors hover:bg-c-surface-2"
        >
          Ver biblioteca
        </Link>
      </div>
    </main>
  );
}
