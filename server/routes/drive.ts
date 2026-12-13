/**
 * Google Drive direct upload route handlers:
 * - GET  /api/upload/session — buat token sesi upload (HMAC)
 * - POST /api/drive/init-upload — inisiasi upload resumable di Drive
 * - POST /api/drive/finalize-upload — verifikasi & simpan metadata file
 * - GET  /api/upload/:code — proxy stream file dari Drive (preview/unduh)
 *
 * KEAMANAN (lihat server/routes/upload-auth.test.ts):
 * - Sesi upload HANYA diberikan kepada admin atau pelanggan yang benar-benar
 *   punya pesanan. Dulu endpoint ini anonim, sehingga siapa pun bisa memakai
 *   folder Drive studio (service account) sebagai tempat menitipkan file.
 * - File hanya disajikan bila pemanggil adalah admin, pelanggan pemilik
 *   pesanan terkait, atau memegang tautan bertanda tangan (`t=`). Kode upload
 *   sengaja TIDAK dianggap rahasia: dibuat dari bagian sesi + timestamp.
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
  uploadFileAccessToken,
  verifyFileAccessToken,
  verifyUploadToken,
} from '../gateways/drive';
import { trustedUploadOrigin } from '../../src/lib/gateway-config';
import { normalizeWA } from '../../src/lib/format';
import { verifyAdminHeader } from '../lib/middleware';
import { resolveCustomerCaller } from '../lib/customer-session';
import { driveUploadFinalizeRequestSchema, driveUploadInitRequestSchema } from '../lib/request-schemas';

/**
 * Siapa yang boleh membuat sesi upload?
 * - admin (bearer sah), atau
 * - pelanggan yang nomornya terdaftar pada minimal satu pesanan lama/baru.
 *
 * Nomor diambil lewat `resolveCustomerCaller` supaya sesi bertanda tangan
 * dipakai bila tersedia; header `x-customer-wa` tetap diterima selama masa
 * migrasi (sama seperti rute lain). Kepemilikan tetap diverifikasi ke pesanan
 * di server — header saja tidak pernah cukup.
 */
async function resolveUploadCaller(req: express.Request): Promise<'admin' | 'customer' | null> {
  if (verifyAdminHeader(req).ok) return 'admin';
  const wa = normalizeWA(resolveCustomerCaller(req).wa);
  if (!wa) return null;
  const orders = await storeRepo.getOrders();
  const owns = orders.some((o) => normalizeWA(String(o.wa ?? '')) === wa);
  return owns ? 'customer' : null;
}

export function mountDriveRoutes(app: express.Express): void {
  // Google Drive Direct Upload Session & Endpoints
  app.get('/api/upload/session', async (req, res) => {
    // Identitas dicek LEBIH DULU, sebelum status Drive. Kalau urutannya
    // dibalik, pemanggil anonim mendapat 503 saat Drive mati — dan itu sudah
    // cukup memberi tahu bahwa endpoint ini ada dan terbuka.
    const caller = await resolveUploadCaller(req);
    if (!caller) {
      return res.status(403).json({
        error: 'Sesi upload hanya untuk pemesan terdaftar.',
        // Pelanggan baru belum punya pesanan, jadi tidak bisa unggah berkas
        // sebelum memesan. Pesan ini memberi jalan keluar yang jelas.
        hint: 'Pesan dulu tanpa berkas, lalu unggah berkas dari halaman pesanan Anda.',
      });
    }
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
      const signed = `/api/upload/${saved.code}?t=${uploadFileAccessToken(saved.code)}`;
      res.json({
        id: saved.id,
        code: saved.code,
        url: signed,
        proxyUrl: signed,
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
    const code = String(req.params.code ?? '');

    // 1) Tautan bertanda tangan — boleh tanpa identitas karena tanda tangan
    //    itulah buktinya, dan hanya diberikan ke pemilik saat upload selesai.
    let allowed = verifyFileAccessToken(code, req.query.t);
    // 2) Admin.
    if (!allowed) allowed = verifyAdminHeader(req).ok;
    // 3) Pelanggan pemilik pesanan. Relasi dipakai apa adanya dari data yang
    //    sudah ada: kolom tautan berkas di pesanan memuat kode upload ini.
    if (!allowed) {
      const wa = normalizeWA(String(req.get('x-customer-wa') ?? ''));
      if (wa) {
        const orders = await storeRepo.getOrders();
        allowed = orders.some(
          (o) =>
            normalizeWA(String(o.wa ?? '')) === wa && String(o.file_link ?? '').includes(code),
        );
      }
    }
    if (!allowed) {
      return res.status(403).send('Tautan berkas tidak sah atau sudah tidak berlaku.');
    }

    const upload = await storeRepo.getUploadByCode(code);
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
      res.setHeader('Cache-Control', 'private, no-store');
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).send('Gagal mengambil file dari Google Drive.');
    }
  });
}
