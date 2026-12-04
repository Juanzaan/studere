import type { LegalDoc } from "@/lib/legal/types";
import { StudereWordmark } from "@/components/brand/studere-logo";
import { KoiPond } from "@/components/koi-pond";

interface LegalDocPageProps {
  doc: LegalDoc;
  otherLang: { href: string; label: string };
  backHref: string;
  backLabel: string;
}

/** "2026-12-04" as "4 de diciembre de 2026" / "4 December 2026". */
function formatLegalDate(iso: string, lang: "es" | "en") {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === "es" ? "es-UY" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function LegalDocPage({ doc, otherLang, backHref, backLabel }: LegalDocPageProps) {
  return (
    <main lang={doc.lang} className="mx-auto w-full max-w-[44rem] px-5 pb-16 pt-6 sm:px-6 sm:pt-8">
      <header className="mb-10">
        <div className="flex items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- "/" is the static landing (proxy rewrite) */}
          <a href="/" aria-label="Studere" className="tap inline-flex items-center font-serif text-[20px] font-semibold italic text-c-text">
            <StudereWordmark animate={false} />
          </a>
          <a href={backHref} className="tap inline-flex items-center text-[13px] text-c-muted transition-colors hover:text-c-text">
            ← {backLabel}
          </a>
        </div>
        <h1 className="mt-10 font-serif text-[clamp(30px,5vw,40px)] font-medium leading-tight tracking-[-0.01em] text-c-text">{doc.title}</h1>
        <p className="mt-2 text-[13px] text-c-muted">
          {doc.updatedLabel}: {formatLegalDate(doc.updated, doc.lang)}
        </p>
        <a
          href={otherLang.href}
          className="tap mt-4 inline-flex items-center rounded-btn border border-c-border px-3 py-1.5 text-[13px] text-c-text transition-colors hover:bg-c-surface-2"
        >
          {otherLang.label}
        </a>
      </header>

      <p className="mb-10 text-[16px] leading-[1.65] text-c-text">{doc.intro}</p>

      {doc.sections.map((section) => (
        <section key={section.id} className="mb-9">
          <h2 className="mb-3 font-serif text-[21px] font-medium leading-snug text-c-text">{section.heading}</h2>
          {section.paragraphs?.map((paragraph, i) => (
            <p key={i} className="mb-2 text-[15px] leading-[1.65] text-c-text/85">
              {paragraph}
            </p>
          ))}
          {section.list ? (
            <ul className="mb-3 list-disc pl-5 marker:text-c-muted">
              {section.list.map((item, i) => (
                <li key={i} className="mb-1 text-[15px] leading-[1.65] text-c-text/85">
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
          {section.afterList?.map((paragraph, i) => (
            <p key={i} className="mb-2 text-[15px] leading-[1.65] text-c-text/85">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <KoiPond variantId="legal" floatingToggle />
    </main>
  );
}