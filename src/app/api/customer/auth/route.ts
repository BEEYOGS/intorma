import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { normalizeWA } from "@/lib/format";

export const runtime = "nodejs";

function mapOrder(r: any) {
  return {
    id: Number(r.id), code: String(r.code), service_id: String(r.service_id ?? ""), service_label: String(r.service_label ?? ""),
    category: String(r.category ?? "design"), name: String(r.name ?? ""), wa: String(r.wa ?? ""), brief: String(r.brief ?? ""),
    file_link: String(r.file_url ?? r.ref_link ?? ""), file_name: "", qty: r.qty==null?null:Number(r.qty), width_cm: r.width_cm==null?null:Number(r.width_cm),
    height_cm: r.height_cm==null?null:Number(r.height_cm), unit_label: String(r.unit_label ?? ""), unit_rate: r.unit_rate==null?null:Number(r.unit_rate),
    subtotal: r.subtotal==null?(r.price==null?null:Number(r.price)):Number(r.subtotal), discount_amount: Number(r.discount_amount ?? 0), promo_code: String(r.promo_code ?? ""),
    price: r.price==null?null:Number(r.price), paid: Boolean(r.paid), payment_status: String(r.payment_status ?? (r.paid?"approved":"none")), status: String(r.status ?? "menunggu"),
    deadline_at: r.deadline_at ? new Date(r.deadline_at).toISOString() : (r.deadline ? new Date(r.deadline).toISOString() : null),
    admin_note: "", snapshot: r.snapshot ?? r.options ?? null,
    created_at: new Date(r.created_at).toISOString(), updated_at: new Date(r.updated_at).toISOString(),
  };
}

export async function POST(req: Request) {
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  const wa = normalizeWA(String(body.wa ?? ""));
  const name = String(body.name ?? "").trim();
  if (!wa) return NextResponse.json({ error: "Nomor WhatsApp tidak valid." }, { status: 400 });
  try {
    const rows = await sql`select * from orders where wa=${wa} order by created_at desc limit 100` as any[];
    const orders = rows.map(mapOrder);
    const resolvedName = name || orders[0]?.name || "Pelanggan";
    return NextResponse.json({ customer: { name: resolvedName, wa }, orders });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal memuat portal." }, { status: 500 });
  }
}
