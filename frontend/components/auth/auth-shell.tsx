import type { ReactNode } from "react";
import styles from "./auth.module.css";
import { StudereWordmark } from "@/components/brand/studere-logo";
import { KoiPond } from "@/components/koi-pond";

/**
 * Brand column + card frame shared by sign-in and sign-up.
 * Ported from the studere-auth.html prototype.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.grain} aria-hidden="true" />
      {/* One grid, two orders: on desktop the brand column sits left of the card;
          on a phone the wordmark and the headline come first, then the form, and
          the longer pitch moves under it so the main button is above the fold. */}
      <div className={styles.shell}>
        <header className={styles.intro}>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- "/" is the static landing (proxy rewrite); it needs a full page load */}
          <a className={styles.wordmark} href="/" aria-label="Studere, volver al inicio">
            <StudereWordmark />
          </a>
          <h1 className={styles.title}>
            De la clase al material.
            <br />
            <em>Sin reescribir todo.</em>
          </h1>
        </header>

        <main className={styles.panelCol}>
          <div className={styles.card} data-pond-surface>
            {children}
          </div>
        </main>

        <aside className={styles.details} aria-label="Qué incluye">
          <p className={styles.copy}>
            Subí audio, video o apuntes. Studere arma transcripción, flashcards, mapa y
            quiz listos para repasar.
          </p>
          <ul className={styles.list}>
            <li>Cancelás cuando quieras</li>
            <li>Tu material no se usa para entrenar modelos públicos</li>
            <li>Un plan, todo el kit</li>
          </ul>
        </aside>

        <p className={styles.foot}>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- static landing, full page load */}
          <a href="/">← Volver al inicio</a>
        </p>
      </div>
      <KoiPond variantId="cuenta" dark floatingToggle />
    </div>
  );
}
