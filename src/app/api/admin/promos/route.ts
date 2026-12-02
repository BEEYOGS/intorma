import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  try {
    const code = String(body.code||"").toUpperCase().replace(/[^A-Z0-9-]/g,"").slice(0,32);
    if (!code) return NextResponse.json({ error: "Kode promo wajib diisi." }, { status: 400 });
    const rows = await sql`insert into promo_codes (code, description, type, value, min_order, max_discount, active) values (${code}, ${String(body.description||"")}, ${body.type==="percent"?"percent":"fixed"}, ${Number(body.value||0)}, ${Number(body.min_order||0)}, ${body.max_discount==null?null:Number(body.max_discount)}, ${body.active!==false}) returning *` as any[];
    const p = rows[0];
    return NextResponse.json({ promo: { id: String(p.id), code: String(p.code), description: String(p.description||""), type: p.type, value: Number(p.value||0), min_order: Number(p.min_order||0), max_discount: p.max_discount==null?null:Number(p.max_discount), active: Boolean(p.active), used_count: Number(p.used_count||0) } });
  } catch (e:any) { return NextResponse.json({ error: e?.message || "Gagal membuat promo." }, { status: 500 }); }
}
