"use client";

import { Suspense } from "react";
import { AppProvider } from "@/lib/newui/router";
import { HomePage } from "@/components/newui/pages/customer/HomePage";

export function HomeRoute() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#fafafa] dark:bg-[#09090b]" />}>
      <AppProvider>
        <HomePage />
      </AppProvider>
    </Suspense>
  );
}
