import type { Metadata } from "next";
import { MateriaList } from "@/components/materias/materia-list";

export const metadata: Metadata = { title: "Materias | Studere" };

export default function Page() {
  return <MateriaList />;
}
