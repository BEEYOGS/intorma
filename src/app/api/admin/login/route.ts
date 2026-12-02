import { NextResponse } from "next/server";
import { verifyAdminCredential } from "@/lib/auth";
import { signAdminToken } from "@/lib/newui/admin-auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  const password = String(body?.password ?? "");
  if (!password) return NextResponse.json({ error: "Password wajib diisi." }, { status: 400 });
  const cred = await verifyAdminCredential(password).catch(() => null);
  if (!cred) return NextResponse.json({ error: "Password salah." }, { status: 401 });
  return NextResponse.json({ token: signAdminToken() });
}
