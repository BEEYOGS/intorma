import type { Metadata } from "next";
import { OrderRoute } from "@/components/newui/CustomerRoutes";
export const metadata: Metadata = { title: "Pesan — in.torma", alternates: { canonical: "/order" } };
export default function Page() { return <OrderRoute />; }
