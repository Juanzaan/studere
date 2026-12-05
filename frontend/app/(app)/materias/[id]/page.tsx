import type { Metadata } from "next";
import { MateriaPage } from "@/components/materias/materia-page";

export const metadata: Metadata = { title: "Materia | Studere" };

/** Ids derived from a subject carry ":" and spaces, so links encode them. */
function decodeId(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MateriaPage materiaId={decodeId(id)} />;
}
