import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getPaymentSettings } from "@/lib/settings";
import { normalizeCode } from "@/lib/codes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function mapOrder(r: any) {
  return {
    id: Number(r.id),
    code: String(r.code),
    service_id: String(r.service_id ?? ""),
    service_label: String(r.service_label ?? r.service_name ?? "Layanan"),
    category: String(r.category ?? "design"),
    name: String(r.name ?? ""),
    wa: String(r.wa ?? ""),
    brief: String(r.brief ?? ""),
    file_link: String(r.file_link ?? r.ref_link ?? ""),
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
    admin_note: String(r.admin_note ?? r.note ?? ""),
    snapshot: r.snapshot ? (typeof r.snapshot === "string" ? JSON.parse(r.snapshot) : r.snapshot) : null,
    created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
    access_token: r.access_token ? String(r.access_token) : undefined,
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCode(raw);
  try {
    const rows = await sql`select * from orders where code = ${code} limit 1`;
    const r = rows[0] as any;
    if (!r) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    const settingsRaw = await getPaymentSettings();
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
    return NextResponse.json({ order: mapOrder(r), settings });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal memuat pesanan." }, { status: 500 });
  }
}

