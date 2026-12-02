import { NextResponse } from "next/server";
import { sql, getServicesWithOptions } from "@/lib/db";
import { getPaymentSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const [services, settingsRaw, reviewsRows, activityRows] = await Promise.all([
      getServicesWithOptions(),
      getPaymentSettings(),
      sql`select id, name, role, rating, comment, approved, created_at, order_code from reviews where approved = true order by created_at desc limit 20`.catch(() => []),
      sql`select id, service_label as service, status, created_at from orders order by created_at desc limit 10`.catch(() => []),
    ]);

    const settings = {
      enabled: settingsRaw.enabled,
      bankName: settingsRaw.bankName,
      bankAccount: settingsRaw.bankAccount,
      bankHolder: settingsRaw.bankHolder,
      note: settingsRaw.note,
      waNumber: "6289617607952",
      waDisplay: "+62 896-1760-7952",
      reminderEnabled: false,
      digestEnabled: false,
      reorderEnabled: false,
    };

    const reviews = (reviewsRows as any[]).map((r) => ({
      id: String(r.id ?? r.order_code ?? Math.random()),
      order_code: r.order_code ? String(r.order_code) : undefined,
      name: String(r.name ?? "Pelanggan"),
      role: String(r.role ?? "Pelanggan"),
      rating: Number(r.rating ?? 5),
      comment: String(r.comment ?? ""),
      approved: Boolean(r.approved),
      created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    }));

    const activity = (activityRows as any[]).map((o) => ({
      id: Number(o.id ?? 0),
      service: String(o.service ?? "Layanan"),
      status: String(o.status ?? "menunggu"),
      created_at: o.created_at ? new Date(o.created_at).toISOString() : new Date().toISOString(),
    }));

    return NextResponse.json({ services, settings, reviews, activity });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal memuat data" }, { status: 500 });
  }
}
