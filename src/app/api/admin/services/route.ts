import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const denied = requireAdmin(req); if (denied) return denied;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  const id = String(body.id || body.name || "svc").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || `svc-${Date.now()}`;
  try {
    const rows = await sql`
      insert into services (id, name, blurb, price_from, days, sort, active, pricing_mode, pricing_model, unit_label, min_qty, max_qty, category, min_price, round_to, min_area_m2, requires_file, price_note)
      values (${id}, ${String(body.name||"Layanan")}, ${String(body.blurb||"")}, ${Number(body.price_from||0)}, ${Number(body.days||1)}, ${Number(body.sort||0)}, ${body.active!==false}, ${String(body.pricing_model||"flat")==="per_unit"?"per_unit":"flat"}, ${String(body.pricing_model||"flat")}, ${String(body.unit_label||"")}, ${Number(body.min_qty||1)}, ${Number(body.max_qty||10000)}, ${String(body.category||"design")}, ${Number(body.min_price||0)}, ${Number(body.round_to||0)}, ${Number(body.min_area_m2||1)}, ${Boolean(body.requires_file)}, ${String(body.price_note||"")})
      on conflict (id) do update set name=excluded.name
      returning *
    ` as any[];
    return NextResponse.json({ service: { ...rows[0], option_groups: body.option_groups ?? [] } });
  } catch (e: any) { return NextResponse.json({ error: e?.message || "Gagal membuat layanan." }, { status: 500 }); }
}
