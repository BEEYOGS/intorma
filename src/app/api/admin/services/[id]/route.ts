import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";

export const runtime = "nodejs";
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  try {
    const cur = (await sql`select * from services where id=${id} limit 1` as any[])[0];
    if (!cur) return NextResponse.json({ error: "Layanan tidak ditemukan." }, { status: 404 });
    const m = { ...cur, ...body };
    const rows = await sql`
      update services set name=${String(m.name)}, blurb=${String(m.blurb??"")}, price_from=${Number(m.price_from||0)}, days=${Number(m.days||1)}, sort=${Number(m.sort||0)}, active=${Boolean(m.active)}, pricing_mode=${String(m.pricing_model||m.pricing_mode||"flat")==="per_unit"?"per_unit":"flat"}, pricing_model=${String(m.pricing_model||m.pricing_mode||"flat")}, unit_label=${String(m.unit_label||"")}, min_qty=${Number(m.min_qty||1)}, max_qty=${Number(m.max_qty||10000)}, category=${String(m.category||"design")}, min_price=${Number(m.min_price||0)}, round_to=${Number(m.round_to||0)}, min_area_m2=${Number(m.min_area_m2||1)}, requires_file=${Boolean(m.requires_file)}, price_note=${String(m.price_note||"")}
      where id=${id} returning *
    ` as any[];
    return NextResponse.json({ service: { ...rows[0], option_groups: body.option_groups ?? [] } });
  } catch (e: any) { return NextResponse.json({ error: e?.message || "Gagal memperbarui layanan." }, { status: 500 }); }
}
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(req); if (denied) return denied;
  const { id } = await params;
  try { await sql`update services set active=false where id=${id}`; return NextResponse.json({ ok: true }); }
  catch (e: any) { return NextResponse.json({ error: e?.message || "Gagal menghapus layanan." }, { status: 500 }); }
}
