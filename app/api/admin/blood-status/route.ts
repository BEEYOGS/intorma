import { NextResponse } from 'next/server';
import { getBloodWasmDiagnostics } from '../../../../server/lib/blood-wasm';
import { authorizeNextAdmin } from '../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['settings:manage', 'dashboard:all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const diag = await getBloodWasmDiagnostics();
  return NextResponse.json(diag, { headers: { 'cache-control': 'no-store' } });
}
