/**
 * Google Drive direct upload route handlers:
 * - GET  /api/upload/session — buat token sesi upload (HMAC)
 * - POST /api/drive/init-upload — inisiasi upload resumable di Drive
 * - POST /api/drive/finalize-upload — verifikasi & simpan metadata file
 * - GET  /api/upload/:code — proxy stream file dari Drive (preview/unduh)
 */
import crypto from 'node:crypto';
import express from 'express';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import {
  createUploadToken,
  getDriveFileMeta,
  initDriveResumableUpload,
  streamDriveFile,
  verifyUploadToken,
} from '../gateways/drive';
import { trustedUploadOrigin } from '../../src/lib/gateway-config';
import { driveUploadFinalizeRequestSchema, driveUploadInitRequestSchema } from '../lib/request-schemas';

export function mountDriveRoutes(app: express.Express): void {
  // Google Drive Direct Upload Session & Endpoints
  app.get('/api/upload/session', (_req, res) => {
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum aktif di server.', drive: false });
    }
    const sessionId = crypto.randomBytes(8).toString('hex');
    const token = createUploadToken(sessionId);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ token, drive: true });
  });

  app.post('/api/drive/init-upload', async (req, res) => {
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum dikonfigurasi.', drive: false });
    }
    const tokenData = verifyUploadToken(req.headers['x-upload-token'] as string | undefined);
    if (!tokenData) {
      return res.status(401).json({ error: 'Token sesi upload kedaluwarsa.' });
    }
    const parsedBody = driveUploadInitRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? 'Nama atau ukuran file tidak valid (maks 200 MB).' });
    }
    const { fileName, mimeType, fileSize } = parsedBody.data;
    try {
      const origin = trustedUploadOrigin(req.headers.origin, env.siteUrl, env.isProduction);
      const session = await initDriveResumableUpload({
        name: fileName,
        mime: mimeType,
        size: Math.floor(fileSize),
        origin,
      });
      res.json({ uploadUrl: session.uploadUrl, formattedFileName: session.name });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gagal menyiapkan sesi Google Drive.',
      });
    }
  });

  app.post('/api/drive/finalize-upload', async (req, res) => {
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum dikonfigurasi.' });
    }
    const tokenData = verifyUploadToken(req.headers['x-upload-token'] as string | undefined);
    if (!tokenData) {
      return res.status(401).json({ error: 'Token sesi upload kedaluwarsa.' });
    }
    const parsedBody = driveUploadFinalizeRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? 'ID file Google Drive tidak valid.' });
    }
    const { driveFileId } = parsedBody.data;
    try {
      const meta = await getDriveFileMeta(driveFileId);
      const code = `u${tokenData.sessionId.slice(0, 6)}${Date.now().toString(36)}`;
      const saved = await storeRepo.recordUpload({
        code,
        file_name: meta.name,
        mime: meta.mimeType,
        size: meta.size,
        drive_file_id: meta.id,
        drive_web_link: meta.webViewLink,
      });
      res.json({
        id: saved.id,
        code: saved.code,
        url: meta.webViewLink || `/api/upload/${saved.code}`,
        proxyUrl: `/api/upload/${saved.code}`,
        name: saved.file_name,
        size: saved.size,
        mime: saved.mime,
        storage: 'drive',
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gagal memverifikasi file di Google Drive.',
      });
    }
  });

  app.get('/api/upload/:code', async (req, res) => {
    const upload = await storeRepo.getUploadByCode(req.params.code);
    if (!upload || !upload.drive_file_id) {
      return res.status(404).send('File tidak ditemukan.');
    }
    try {
      const upstream = await streamDriveFile(upload.drive_file_id, req.headers.range);
      res.status(upstream.status === 206 ? 206 : 200);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || upload.mime);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${upload.file_name.replace(/["\\]/g, '_')}"`,
      );
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).send('Gagal mengambil file dari Google Drive.');
    }
  });
}
