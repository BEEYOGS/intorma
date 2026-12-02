import { NextResponse } from "next/server";
import { sql, getServicesWithOptions } from "@/lib/db";
import { getPaymentSettings } from "@/lib/settings";
import { requireAdmin } from "@/lib/newui/admin-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function mapOrder(r: any) {
  return {
    id: Number(r.id),
    code: String(r.code),
    service_id: String(r.service_id ?? ""),
    service_label: String(r.service_label ?? "Layanan"),
    category: String(r.category ?? "design"),
    name: String(r.name ?? ""),
    wa: String(r.wa ?? ""),
    brief: String(r.brief ?? ""),
    file_link: String(r.file_url ?? r.ref_link ?? ""),
    file_name: String(r.file_name ?? ""),
    qty: r.qty == null ? null : Number(r.qty),
    width_cm: r.width_cm == null ? null : Number(r.width_cm),
    height_cm: r.height_cm == null ? null : Number(r.height_cm),
    unit_label: String(r.unit_label ?? ""),
    unit_rate: r.unit_rate == null ? null : Number(r.unit_rate),
    subtotal: r.subtotal == null ? (r.price == null ? null : Number(r.price)) : Number(r.subtotal),
    discount_amount: Number(r.discount_amount ?? 0),
    promo_code: String(r.promo_code ?? ""),
    price: r.price == null ? null : Number(r.price),
    paid: Boolean(r.paid),
    payment_status: String(r.payment_status ?? (r.paid ? "approved" : "none")),
    payment_proof_note: String(r.payment_proof_note ?? ""),
    payment_proof_at: r.payment_proof_at ? new Date(r.payment_proof_at).toISOString() : undefined,
    status: String(r.status ?? "menunggu"),
    deadline_at: r.deadline_at ? new Date(r.deadline_at).toISOString() : (r.deadline ? new Date(r.deadline).toISOString() : null),
    admin_note: String(r.admin_note ?? r.internal_note ?? r.note ?? ""),
    snapshot: r.snapshot ? (typeof r.snapshot === "string" ? JSON.parse(r.snapshot) : r.snapshot) : (r.options ? (typeof r.options === "string" ? JSON.parse(r.options) : r.options) : null),
    created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
  };
}

export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const [services, settingsRaw, orderRows, promoRows, reviewRows] = await Promise.all([
      getServicesWithOptions(),
      getPaymentSettings(),
      sql`select * from orders order by created_at desc limit 500`.catch(() => []),
      sql`select * from promo_codes order by created_at desc`.catch(() => []),
      sql`select * from reviews order by created_at desc limit 200`.catch(() => []),
    ]);

    const orders = (orderRows as any[]).map(mapOrder);

    const settings = {
      enabled: settingsRaw.enabled,
      bankName: settingsRaw.bankName,
      bankAccount: settingsRaw.bankAccount,
      bankHolder: settingsRaw.bankHolder,
      note: settingsRaw.note,
      waNumber: "6289617607952",
      waDisplay: "+62 896-1760-7952",
      reminderEnabled: false, digestEnabled: false, reorderEnabled: false,
    };

    const promos = (promoRows as any[]).map((p) => ({
      id: String(p.id ?? p.code),
      code: String(p.code ?? ""),
      description: String(p.description ?? ""),
      type: (p.type === "percent" ? "percent" : "fixed") as "percent" | "fixed",
      value: Number(p.value ?? 0),
      min_order: Number(p.min_order ?? 0),
      max_discount: p.max_discount == null ? null : Number(p.max_discount),
      active: Boolean(p.active),
      used_count: Number(p.used_count ?? 0),
    }));

    const reviews = (reviewRows as any[]).map((r) => ({
      id: String(r.id ?? ""),
      order_code: r.order_code ? String(r.order_code) : undefined,
      name: String(r.name ?? "Pelanggan"),
      role: String(r.role ?? "Pelanggan"),
      rating: Number(r.rating ?? 5),
      comment: String(r.comment ?? ""),
      approved: Boolean(r.approved),
      created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    }));

    // Build customer summaries
    const byWa = new Map<string, any>();
    for (const o of orders) {
      const key = o.wa || o.name;
      if (!byWa.has(key)) byWa.set(key, { wa: o.wa, name: o.name, orders: 0, paid_orders: 0, spent: 0, due: 0, last_at: o.created_at, first_at: o.created_at, history: [] });
      const c = byWa.get(key);
      c.orders += 1;
      if (o.paid) { c.paid_orders += 1; c.spent += Number(o.price ?? 0); }
      else if (o.status !== "batal") { c.due += Number(o.price ?? 0); }
      if (o.created_at > c.last_at) c.last_at = o.created_at;
      if (o.created_at < c.first_at) c.first_at = o.created_at;
      c.history.push(o);
    }
    const customers = Array.from(byWa.values()).sort((a,b) => (b.last_at > a.last_at ? 1 : -1));

    return NextResponse.json({ orders, services, promos, reviews, customers, settings, audits: [] });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal memuat dashboard." }, { status: 500 });
  }
}
