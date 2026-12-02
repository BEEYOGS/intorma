"use client";

import { Suspense } from "react";
import { AppProvider } from "@/lib/newui/router";
import { CatalogPage } from "@/components/newui/pages/customer/CatalogPage";
import { CalculatorPage } from "@/components/newui/pages/customer/CalculatorPage";
import { OrderPage } from "@/components/newui/pages/customer/OrderPage";
import { TrackPage } from "@/components/newui/pages/customer/TrackPage";
import { NotaPage } from "@/components/newui/pages/customer/NotaPage";
import { PortalPage } from "@/components/newui/pages/customer/PortalPage";
import { FaqPage } from "@/components/newui/pages/customer/FaqPage";
import { DownloadPage } from "@/components/newui/pages/customer/DownloadPage";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#fafafa] dark:bg-[#09090b]" />}>
      <AppProvider>{children}</AppProvider>
    </Suspense>
  );
}

export function CatalogRoute() { return <Shell><CatalogPage /></Shell>; }
export function CalculatorRoute() { return <Shell><CalculatorPage /></Shell>; }
export function OrderRoute() { return <Shell><OrderPage /></Shell>; }
export function TrackRoute({ code }: { code?: string }) { return <Shell><TrackPage codeParam={code} /></Shell>; }
export function NotaRoute({ code }: { code: string }) { return <Shell><NotaPage code={code} /></Shell>; }
export function PortalRoute() { return <Shell><PortalPage /></Shell>; }
export function FaqRoute() { return <Shell><FaqPage /></Shell>; }
export function DownloadRoute() { return <Shell><DownloadPage /></Shell>; }
