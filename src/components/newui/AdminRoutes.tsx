"use client";
import { Suspense } from "react";
import { AppProvider } from "@/lib/newui/router";
import { AdminLoginPage } from "@/components/newui/pages/admin/AdminLoginPage";
import { AdminOrdersPage } from "@/components/newui/pages/admin/AdminOrdersPage";
import { AdminAnalyticsPage } from "@/components/newui/pages/admin/AdminAnalyticsPage";
import { AdminServicesPage } from "@/components/newui/pages/admin/AdminServicesPage";
import { AdminCustomersPage } from "@/components/newui/pages/admin/AdminCustomersPage";
import { AdminPaymentsPage } from "@/components/newui/pages/admin/AdminPaymentsPage";
import { AdminPromosPage } from "@/components/newui/pages/admin/AdminPromosPage";
import { AdminReviewsPage } from "@/components/newui/pages/admin/AdminReviewsPage";
import { AdminSettingsPage } from "@/components/newui/pages/admin/AdminSettingsPage";

function Shell({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="min-h-dvh bg-[#fafafa] dark:bg-[#09090b]" />}><AppProvider>{children}</AppProvider></Suspense>;
}

export function AdminLoginRoute() { return <Shell><AdminLoginPage /></Shell>; }
export function AdminOrdersRoute() { return <Shell><AdminOrdersPage /></Shell>; }
export function AdminAnalyticsRoute() { return <Shell><AdminAnalyticsPage /></Shell>; }
export function AdminServicesRoute() { return <Shell><AdminServicesPage /></Shell>; }
export function AdminCustomersRoute() { return <Shell><AdminCustomersPage /></Shell>; }
export function AdminPaymentsRoute() { return <Shell><AdminPaymentsPage /></Shell>; }
export function AdminPromosRoute() { return <Shell><AdminPromosPage /></Shell>; }
export function AdminReviewsRoute() { return <Shell><AdminReviewsPage /></Shell>; }
export function AdminSettingsRoute() { return <Shell><AdminSettingsPage /></Shell>; }
