import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";
export const runtime = "nodejs";
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  try {
    const cur = (await sql`select * from promo_codes where id=${Number(id)} limit 1` as any[])[0];
    if (!cur) return NextResponse.json({ error: "Promo tidak ditemukan." }, { status: 404 });
    const m = { ...cur, ...body };
    const rows = await sql`update promo_codes set code=${String(m.code).toUpperCase()}, description=${String(m.description||"")}, type=${m.type==="percent"?"percent":"fixed"}, value=${Number(m.value||0)}, min_order=${Number(m.min_order||0)}, max_discount=${m.max_discount==null?null:Number(m.max_discount)}, active=${Boolean(m.active)} where id=${Number(id)} returning *` as any[];
    const p = rows[0];
    return NextResponse.json({ promo: { id: String(p.id), code: String(p.code), description: String(p.description||""), type: p.type, value: Number(p.value||0), min_order: Number(p.min_order||0), max_discount: p.max_discount==null?null:Number(p.max_discount), active: Boolean(p.active), used_count: Number(p.used_count||0) } });
  } catch (e:any) { return NextResponse.json({ error: e?.message || "Gagal memperbarui promo." }, { status: 500 }); }
}
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  try { await sql`delete from promo_codes where id=${Number(id)}`; return NextResponse.json({ ok: true }); }
  catch (e:any) { return NextResponse.json({ error: e?.message || "Gagal menghapus promo." }, { status: 500 }); }
}
