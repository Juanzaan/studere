import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { AppShell } from "@/components/app-shell";

// Clerk is mounted only where an account is used (the app and the auth
// pages), so the legal pages and the 404 load no auth code.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <AppShell>{children}</AppShell>
    </ClerkProvider>
  );
}
