import { Suspense } from "react";
import type { Metadata } from "next";
import { BillingPage } from "@/components/billing-page";

export const metadata: Metadata = { title: "Tu plan · Studere" };

export default function Page() {
  return (
    <Suspense>
      <BillingPage />
    </Suspense>
  );
}
