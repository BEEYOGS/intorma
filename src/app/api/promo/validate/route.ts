import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { sql } from "@/lib/db";
import { clientErrorMessage } from "@/lib/error";
import { calculatePromoDiscount, normalizePromoCode, promoUnavailableReason } from "@/lib/promo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const limited = await guardRate("promo_validate", 20);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const data = (body ?? {}) as Record<string, unknown>;
  const code = normalizePromoCode(typeof data.code === "string" ? data.code : "");
  const amount = Number(data.amount);

  if (!code) return NextResponse.json({ error: "Kode promo wajib diisi." }, { status: 400 });
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Total pesanan belum tersedia." }, { status: 400 });
  }

  try {
    const rows = (await sql`
      select code, type, value, min_order, max_discount, usage_limit, used_count, active, expires_at
      from promo_codes
      where code = ${code}
    `) as Array<Record<string, unknown>>;

    const promo = rows[0];
    const unavailable = promoUnavailableReason(promo, amount);
    if (unavailable) {
      const status = !promo ? 404 : 400;
      return NextResponse.json({ error: unavailable }, { status });
    }
    const discount = calculatePromoDiscount(promo, amount);

    return NextResponse.json({
      ok: true,
      code: String(promo.code),
      type: String(promo.type),
      value: Number(promo.value),
      discount,
      final: amount - discount,
    });
  } catch (error) {
    return NextResponse.json(
      { error: clientErrorMessage(error, "Gagal memvalidasi promo.") },
      { status: 500 },
    );
  }
}
