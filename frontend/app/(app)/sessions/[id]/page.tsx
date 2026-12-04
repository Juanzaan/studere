import type { Metadata } from "next";
import { SessionPageShell } from "@/components/session-page-shell";

export const metadata: Metadata = {
  title: "Sesión de estudio | Studere",
  description: "Resumen, flashcards, quiz y material de estudio generado con IA.",
  openGraph: {
    title: "Sesión de estudio | Studere",
    description: "Resumen, flashcards, quiz y material de estudio generado con IA.",
    type: "article",
    locale: "es_AR",
  },
};

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SessionPageShell sessionId={id} />;
}
