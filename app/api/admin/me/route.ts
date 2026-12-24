import { NextResponse } from 'next/server';
import { getPermissionsForRoles } from '../../../../src/lib/rbac';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['dashboard:own']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({
    actor: auth.actor,
    roles: auth.roles,
    permissions: getPermissionsForRoles(auth.roles),
  });
}
