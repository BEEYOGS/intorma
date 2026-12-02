import type { Metadata } from "next";
import { CatalogRoute } from "@/components/newui/CustomerRoutes";
export const metadata: Metadata = { title: "Katalog — in.torma", alternates: { canonical: "/katalog" } };
export default function Page() { return <CatalogRoute />; }
