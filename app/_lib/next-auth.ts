import type express from 'express';
import { verifyAdminHeader, resolveAdminRoles } from '../../server/lib/middleware';
import { refreshRevokedFromDatabase } from '../../server/lib/admin-sessions';
import { rolesHavePermission, type PermissionKey, type RoleKey } from '../../src/lib/rbac';

export async function authorizeNextAdmin(
  req: Request,
  permissions: readonly PermissionKey[],
): Promise<
  | { ok: true; actor: string; roles: RoleKey[] }
  | { ok: false; status: 401 | 403; error: string }
> {
  await refreshRevokedFromDatabase();
  const fakeReq = {
    headers: { authorization: req.headers.get('authorization') ?? undefined },
  } as unknown as express.Request;
  const auth = verifyAdminHeader(fakeReq);
  if (!auth.ok) {
    return { ok: false, status: 401, error: 'Token admin tidak valid atau kedaluwarsa.' };
  }
  (fakeReq as express.Request & { adminActor?: string }).adminActor = auth.actor;
  const roles = await resolveAdminRoles(fakeReq);
  if (!permissions.some((p) => rolesHavePermission(roles, p))) {
    return { ok: false, status: 403, error: 'Akses ditolak: role Anda tidak memiliki izin.' };
  }
  return { ok: true, actor: auth.actor, roles };
}
