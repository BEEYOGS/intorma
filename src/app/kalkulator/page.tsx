import type { Metadata } from "next";
import { CalculatorRoute } from "@/components/newui/CustomerRoutes";
export const metadata: Metadata = { title: "Hitung Cetak — in.torma", alternates: { canonical: "/kalkulator" } };
export default function Page() { return <CalculatorRoute />; }
