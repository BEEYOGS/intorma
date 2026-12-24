import { NextResponse } from 'next/server';
import { z } from 'zod';
import { storeRepo } from '../../../../server/store';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const settingsPatchSchema = z.object({
  bankName: z.string().trim().min(1).max(60).optional(),
  bankAccount: z.string().trim().min(4).max(40).optional(),
  bankHolder: z.string().trim().min(2).max(120).optional(),
  note: z.string().trim().max(500).optional(),
  waNumber: z.string().trim().min(8).max(20).optional(),
  waDisplay: z.string().trim().min(6).max(30).optional(),
  enabled: z.boolean().optional(),
  reminderEnabled: z.boolean().optional(),
  reorderEnabled: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const settings = await storeRepo.getSettings();
  return NextResponse.json({ settings }, { headers: { 'cache-control': 'no-store' } });
}

export async function PUT(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = settingsPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Pengaturan studio tidak valid.' }, { status: 400 });
  }
  const settings = await storeRepo.updateSettings(parsed.data);
  await storeRepo
    .addAudit(auth.actor, 'SETTINGS_UPDATE', 'studio', 'Perbarui pengaturan rekening & operasional.')
    .catch(() => undefined);
  return NextResponse.json({ settings });
}
