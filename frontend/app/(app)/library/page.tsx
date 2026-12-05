import { LibraryPage } from "@/components/library-page";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return <LibraryPage initialQuery={q || ""} />;
}
