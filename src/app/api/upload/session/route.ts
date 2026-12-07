import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { getCustomer } from "@/lib/customer-auth";
import { ensureUploadSessionId } from "@/lib/upload-session";
import { createUploadToken } from "@/lib/upload-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

/**
 * Mengeluarkan token upload yang terikat cookie httpOnly. Dipanggil sekali
 * sebelum upload; tidak pernah mengembalikan isi cookie ke browser.
 */
export async function GET() {
  const limited = await guardRate("upload_session", 30);
  if (limited) return limited;

  const customer = await getCustomer().catch(() => null);
  const sessionId = await ensureUploadSessionId();
  const token = createUploadToken({ customerId: customer?.id ?? null, sessionId });
  if (!token) {
    return NextResponse.json(
      { error: "Penyiapan upload belum aktif. Hubungi admin." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return NextResponse.json(
    { token },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
