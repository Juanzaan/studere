import Link from "next/link";
import { KoiPond } from "@/components/koi-pond";
import { StudereWordmark } from "@/components/brand/studere-logo";

/**
 * 404 in the app's own paper-and-ink look, with one lost koi and a lily pad.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-c-bg px-6 text-center">
      <span className="mb-8 font-serif text-[22px] font-semibold italic text-c-text">
        <StudereWordmark />
      </span>
      <h1 className="font-serif text-[clamp(28px,5vw,44px)] font-medium leading-tight text-c-text">
        Esta página no está en tus apuntes
      </h1>
      <p className="mt-3 max-w-md text-[14px] leading-relaxed text-c-muted">
        Error 404: el enlace puede estar mal escrito o la página ya no existe.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex h-11 items-center rounded-btn bg-c-text px-5 text-[13px] font-semibold text-c-surface transition-transform active:scale-[0.97]"
        >
          Volver al inicio
        </Link>
        <Link
          href="/library"
          className="inline-flex h-11 items-center rounded-btn border border-c-border px-5 text-[13px] font-semibold text-c-text transition-colors hover:bg-c-surface-2"
        >
          Ver biblioteca
        </Link>
      </div>
      <KoiPond variantId="perdido" floatingToggle />
    </main>
  );
}
