import { LibraryPage } from "@/components/library-page";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; agrupar?: string }> }) {
  const { q, agrupar } = await searchParams;
  return <LibraryPage initialQuery={q || ""} initialGroup={agrupar === "materia"} />;
}
