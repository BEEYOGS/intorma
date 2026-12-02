import type { Metadata } from "next";
import { AdminLoginRoute } from "@/components/newui/AdminRoutes";
export const metadata: Metadata = { title: "Login Admin — in.torma" };
export default function Page() { return <AdminLoginRoute />; }
