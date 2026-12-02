import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/newui/admin-auth";

export const runtime = "nodejs";
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  const codes: string[] = Array.isArray(body.codes) ? body.codes.map((c: any) => String(c)) : [];
  if (!codes.length) return NextResponse.json({ updated: 0 });
  let updated = 0;
  for (const code of codes) {
    try {
      if (body.status) await sql`update orders set status=${String(body.status)}, updated_at=now() where code=${code}`;
      if (typeof body.paid === "boolean") await sql`update orders set paid=${body.paid}, paid_at=${body.paid ? new Date().toISOString() : null}, payment_status=${body.paid ? "approved" : "none"}, updated_at=now() where code=${code}`;
      updated++;
    } catch {}
  }
  return NextResponse.json({ updated });
}
