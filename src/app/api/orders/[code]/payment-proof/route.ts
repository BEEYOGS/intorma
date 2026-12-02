import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { normalizeCode } from "@/lib/codes";

export const runtime = "nodejs";
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCode(raw);
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  const note = String(body.note ?? "").slice(0, 500);
  try {
    let rows: any[] = [];
    try {
      rows = await sql`update orders set payment_status='pending_review', payment_proof_note=${note}, payment_proof_at=now(), updated_at=now() where code=${code} returning *` as any[];
    } catch {
      rows = await sql`update orders set payment_status='pending_review', updated_at=now() where code=${code} returning *` as any[];
    }
    const r = rows[0];
    if (!r) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ order: { ...r, id: Number(r.id), code: String(r.code), payment_status: "pending_review", payment_proof_note: note } });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal mengirim bukti pembayaran." }, { status: 500 });
  }
}
