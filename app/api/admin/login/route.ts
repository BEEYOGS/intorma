import { NextResponse } from 'next/server';
import { getEnv } from '../../../../server/env';
import { storeRepo } from '../../../../server/store';
import { signAdminTokenWithJti } from '../../../../server/lib/middleware';
import { recordAdminSession } from '../../../../server/lib/admin-sessions';
import { getPermissionsForRoles } from '../../../../src/lib/rbac';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const env = getEnv();
  if (env.isProduction && env.adminSecretEphemeral) {
    return NextResponse.json(
      { error: 'Konsol admin belum siap: ADMIN_SECRET belum diset di server.' },
      { status: 503 },
    );
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const password = String(body?.password ?? '');
  const verified = await storeRepo.verifyAdminPassword(password);
  if (!verified.ok) {
    await storeRepo
      .addAudit('unknown', 'ADMIN_LOGIN_FAILED', 'auth', 'Percobaan masuk admin gagal')
      .catch(() => undefined);
    return NextResponse.json({ error: 'Password admin tidak sesuai.' }, { status: 401 });
  }
  const roles = await storeRepo.getAdminRoles(verified.actor).catch(() => []);
  if (roles.length === 0) {
    await storeRepo
      .addAudit(verified.actor, 'ADMIN_LOGIN_DENIED_NO_ROLE', 'auth', 'Akun aktif tanpa role yang sah')
      .catch(() => undefined);
    return NextResponse.json({ error: 'Akun ini belum memiliki role aktif.' }, { status: 403 });
  }
  const signed = signAdminTokenWithJti(verified.actor);
  await recordAdminSession(signed.jti, verified.actor, signed.expiresAt);
  await storeRepo
    .addAudit(verified.actor, 'ADMIN_LOGIN', 'auth', 'Masuk konsol admin (Next.js)')
    .catch(() => undefined);
  return NextResponse.json({
    token: signed.token,
    actor: verified.actor,
    roles,
    permissions: getPermissionsForRoles(roles),
  });
}
