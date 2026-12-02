import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";
import { normalizeCode } from "@/lib/codes";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { code: raw } = await params;
  const code = normalizeCode(raw);
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }

  try {
    const rows = await sql`select * from orders where code=${code} limit 1` as any[];
    const cur = rows[0];
    if (!cur) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });

    const status = body.status ?? cur.status;
    const paid = typeof body.paid === "boolean" ? body.paid : cur.paid;
    const payment_status = body.payment_status ?? cur.payment_status ?? (paid ? "approved" : "none");
    const price = body.price === null ? null : (body.price !== undefined ? Number(body.price) : cur.price);
    const admin_note = body.admin_note !== undefined ? String(body.admin_note) : (cur.admin_note ?? cur.internal_note ?? cur.note ?? "");
    const deadline_at = body.deadline_at !== undefined ? (body.deadline_at ? new Date(body.deadline_at).toISOString() : null) : (cur.deadline_at ? new Date(cur.deadline_at).toISOString() : null);

    const upd = await sql`
      update orders set status=${status}, paid=${paid}, payment_status=${payment_status}, price=${price}, note=${admin_note}, internal_note=${admin_note}, deadline_at=${deadline_at}, paid_at=${paid ? (cur.paid_at ?? new Date().toISOString()) : null}, updated_at=now()
      where code=${code} returning *
    ` as any[];
    const r = upd[0];
    return NextResponse.json({ order: {
      id: Number(r.id), code: String(r.code), service_id: String(r.service_id ?? ""), service_label: String(r.service_label ?? ""),
      category: String(r.category ?? "design"), name: String(r.name ?? ""), wa: String(r.wa ?? ""), brief: String(r.brief ?? ""),
      file_link: String(r.file_url ?? r.ref_link ?? ""), file_name: "", qty: r.qty==null?null:Number(r.qty), width_cm: r.width_cm==null?null:Number(r.width_cm),
      height_cm: r.height_cm==null?null:Number(r.height_cm), unit_label: String(r.unit_label ?? ""), unit_rate: r.unit_rate==null?null:Number(r.unit_rate),
      subtotal: r.subtotal==null?(r.price==null?null:Number(r.price)):Number(r.subtotal), discount_amount: Number(r.discount_amount ?? 0), promo_code: String(r.promo_code ?? ""),
      price: r.price==null?null:Number(r.price), paid: Boolean(r.paid), payment_status: String(r.payment_status ?? "none"), status: String(r.status ?? "menunggu"),
      deadline_at: r.deadline_at ? new Date(r.deadline_at).toISOString() : (r.deadline ? new Date(r.deadline).toISOString() : null),
      admin_note: String(r.admin_note ?? r.internal_note ?? r.note ?? ""), snapshot: r.snapshot ?? r.options ?? null,
      created_at: new Date(r.created_at).toISOString(), updated_at: new Date(r.updated_at).toISOString(),
    }});
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal memperbarui pesanan." }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { code: raw } = await params;
  const code = normalizeCode(raw);
  try {
    await sql`delete from orders where code=${code}`;
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal menghapus pesanan." }, { status: 500 });
  }
}
