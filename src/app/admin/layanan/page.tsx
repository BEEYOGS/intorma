import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminServicesRoute } from "@/components/newui/AdminRoutes";
import { requireAdminPermission } from "@/lib/auth";
import { TAB_PERMISSIONS } from "@/lib/admin-tabs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Layanan — in.torma", robots: { index: false } };

export default async function Page() {
  const guard = await requireAdminPermission(TAB_PERMISSIONS.services);
  if ("error" in guard) redirect("/admin/login");
  return <AdminServicesRoute />;
}
