import { NextResponse } from 'next/server';
import { getEnv } from '../../../../server/env';
import { storeRepo } from '../../../../server/store';
import {
  getDriveFileMeta,
  uploadFileAccessToken,
  verifyUploadToken,
} from '../../../../server/gateways/drive';
import { driveUploadFinalizeRequestSchema } from '../../../../server/lib/request-schemas';

export const dynamic = 'force-dynamic';

const UPLOAD_CLAIM_WINDOW_MS = 60 * 60 * 1000;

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
  const parsed = driveUploadFinalizeRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'ID file Google Drive tidak valid.' },
      { status: 400 },
    );
  }
  try {
    const meta = await getDriveFileMeta(parsed.data.driveFileId);
    const code = `u${tokenData.sessionId.slice(0, 6)}${Date.now().toString(36)}`;
    const saved = await storeRepo.recordUpload({
      code,
      file_name: meta.name,
      mime: meta.mimeType,
      size: meta.size,
      drive_file_id: meta.id,
      drive_web_link: meta.webViewLink,
      owner_wa: tokenData.caller === 'admin' ? 'admin' : tokenData.ownerWa || 'tanpa-nomor',
      claimable_until:
        tokenData.caller === 'customer'
          ? new Date(Date.now() + UPLOAD_CLAIM_WINDOW_MS).toISOString()
          : null,
    });
    const proxyUrl = `/api/upload/${saved.code}?t=${uploadFileAccessToken(saved.code)}`;
    return NextResponse.json({
      ok: true,
      code: saved.code,
      fileName: saved.file_name,
      mime: saved.mime,
      size: saved.size,
      url: meta.webViewLink,
      proxyUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan metadata Google Drive.' },
      { status: 502 },
    );
  }
}
