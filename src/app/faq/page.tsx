import type { Metadata } from "next";
import { FaqRoute } from "@/components/newui/CustomerRoutes";
export const metadata: Metadata = { title: "FAQ — in.torma", alternates: { canonical: "/faq" } };
export default function Page() { return <FaqRoute />; }
