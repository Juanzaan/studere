import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { StorageGate } from "@/components/storage-gate";

// The seed page writes through the storage API, so it needs the signed-in
// account's storage loaded, like the app pages.
export default function DevLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <StorageGate>{children}</StorageGate>
    </ClerkProvider>
  );
}
