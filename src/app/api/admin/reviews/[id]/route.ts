import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";
export const runtime = "nodejs";
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  try {
    const rows = await sql`update reviews set approved=${Boolean(body.approved)} where id=${Number(id)} returning *` as any[];
    const r = rows[0];
    if (!r) return NextResponse.json({ error: "Ulasan tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ review: { id: String(r.id), order_code: r.order_code??undefined, name: String(r.name??""), role: String(r.role??"Pelanggan"), rating: Number(r.rating??5), comment: String(r.comment??""), approved: Boolean(r.approved), created_at: new Date(r.created_at).toISOString() } });
  } catch (e:any) { return NextResponse.json({ error: e?.message || "Gagal memoderasi ulasan." }, { status: 500 }); }
}
