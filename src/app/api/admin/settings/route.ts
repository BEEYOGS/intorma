import { NextResponse } from "next/server";
import { savePaymentSettings } from "@/lib/settings";
import { requireAdmin } from "@/lib/newui/admin-auth";

export const runtime = "nodejs";
export async function PUT(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  let body: any; try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 }); }
  const settings = {
    enabled: Boolean(body.enabled),
    bankName: String(body.bankName ?? ""),
    bankAccount: String(body.bankAccount ?? ""),
    bankHolder: String(body.bankHolder ?? ""),
    note: String(body.note ?? ""),
  };
  try {
    await savePaymentSettings(settings as any);
    return NextResponse.json({ settings: { ...settings, waNumber: String(body.waNumber ?? "6289617607952"), waDisplay: String(body.waDisplay ?? ""), reminderEnabled: Boolean(body.reminderEnabled), digestEnabled: Boolean(body.digestEnabled), reorderEnabled: Boolean(body.reorderEnabled) } });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Gagal menyimpan pengaturan." }, { status: 500 });
  }
}
