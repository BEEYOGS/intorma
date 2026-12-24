import { NextResponse } from 'next/server';
import { getEnv } from '../../../../server/env';
import { storeRepo } from '../../../../server/store';
import { initDriveResumableUpload, verifyUploadToken } from '../../../../server/gateways/drive';
import { trustedUploadOrigin } from '../../../../src/lib/gateway-config';
import { driveUploadInitRequestSchema } from '../../../../server/lib/request-schemas';

export const dynamic = 'force-dynamic';

const UPLOAD_QUOTA_PER_HOUR = 10;
const UPLOAD_BYTES_PER_HOUR = 300 * 1024 * 1024;

export async function POST(req: Request) {
  const env = getEnv();
  if (!env.driveEnabled) {
    return NextResponse.json(
      { error: 'Google Drive belum dikonfigurasi.', drive: false },
      { status: 503 },
    );
  }
  const tokenData = verifyUploadToken(req.headers.get('x-upload-token') ?? undefined);
  if (!tokenData) {
    return NextResponse.json({ error: 'Token sesi upload kedaluwarsa.' }, { status: 401 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = driveUploadInitRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Nama atau ukuran file tidak valid (maks 200 MB).' },
      { status: 400 },
    );
  }
  const { fileName, mimeType, fileSize } = parsed.data;

  if (tokenData.caller === 'customer') {
    const owner = tokenData.ownerWa || 'tanpa-nomor';
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const usage = await storeRepo.getUploadUsage(owner, since).catch(() => ({ count: 0, bytes: 0 }));
    if (usage.count >= UPLOAD_QUOTA_PER_HOUR || usage.bytes + fileSize > UPLOAD_BYTES_PER_HOUR) {
      return NextResponse.json(
        { error: 'Batas unggahan per jam tercapai. Coba lagi nanti atau hubungi studio lewat WhatsApp.' },
        { status: 429 },
      );
    }
  }

  try {
    const origin = trustedUploadOrigin(req.headers.get('origin') ?? undefined, env.siteUrl, env.isProduction);
    const session = await initDriveResumableUpload({
      name: fileName,
      mime: mimeType,
      size: Math.floor(fileSize),
      origin,
    });
    return NextResponse.json({ uploadUrl: session.uploadUrl, formattedFileName: session.name });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyiapkan sesi Google Drive.' },
      { status: 502 },
    );
  }
}
