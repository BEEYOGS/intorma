import { NextResponse } from 'next/server';
import { storeRepo } from '../../../../server/store';
import { adminCreateUserRequestSchema } from '../../../../server/lib/request-schemas';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['users:manage']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const users = await storeRepo.listAdminUsersWithRoles();
  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['users:manage']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const raw = await req.json().catch(() => null);
  const parsed = adminCreateUserRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Data akun tidak valid.' },
      { status: 400 },
    );
  }
  const result = await storeRepo.createAdminAccount(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error || 'Gagal membuat akun.' }, { status: result.status ?? 400 });
  }
  await storeRepo.addAudit(
    auth.actor,
    'ADMIN_ACCOUNT_CREATED',
    parsed.data.username,
    (parsed.data.roles ?? ['ADMIN']).join(', '),
  );
  return NextResponse.json({ ok: true, username: parsed.data.username }, { status: 201 });
}
