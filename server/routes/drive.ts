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
  type UploadTokenCaller,
} from '../gateways/drive';
import { trustedUploadOrigin } from '../../src/lib/gateway-config';
import { normalizeWA } from '../../src/lib/format';
import { verifyAdminHeader } from '../lib/middleware';
import { resolveCustomerCaller } from '../lib/customer-session';
import { driveUploadFinalizeRequestSchema, driveUploadInitRequestSchema } from '../lib/request-schemas';
import { logger } from '../logger';

/** Jendela di mana berkas unggahan pelanggan boleh dipakai pada pesanan baru. */
export const UPLOAD_CLAIM_WINDOW_MS = 60 * 60 * 1000;

/** Batas jumlah unggahan per nomor per jam (mencegah Drive studio dipakai sebagai penyimpanan). */
export const UPLOAD_QUOTA_PER_HOUR = 10;

/** Batas total byte per nomor per jam. */
export const UPLOAD_BYTES_PER_HOUR = 300 * 1024 * 1024;

/**
 * Siapa yang boleh membuat sesi upload?
 * - admin (bearer sah), atau
 * - **nomor WA yang valid** (pelanggan lama atau baru).
 *
 * Riwayat keputusan:
 *  - v1: anonim. Siapa pun bisa menitipkan file ke Drive studio. (lubang)
 *  - v2: hanya pelanggan yang sudah punya pesanan. Menutup lubang, tetapi
 *    membuat PELANGGAN BARU tidak bisa mengunggah berkas saat memesan
 *    pertama kali — regresi nyata, karena berkas cetak dipilih sebelum kirim.
 *  - v3 (sekarang): nomor valid boleh unggah. Risiko ditahan dengan dua cara:
 *    (a) berkas pelanggan ditandai "bisa diklaim" hanya selama jendela
 *        singkat dan hanya bisa dipakai pada pesanan BARU (lihat
 *        `markUploadClaimable`), dan
 *    (b) berkas yang tidak pernah diklaim tidak bisa dibaca orang lain —
 *        `GET /api/upload/:code` tetap menolak akses tanpa tautan bertanda
 *        tangan, admin, atau pesanan pemiliknya.
 *    Batas kuota per nomor belum ada; lihat catatan "belum terbukti".
 */
function resolveUploadCallerWa(req: express.Request): string | null {
  return normalizeWA(resolveCustomerCaller(req).wa) || null;
}

async function resolveUploadCaller(req: express.Request): Promise<UploadTokenCaller | null> {
  if (verifyAdminHeader(req).ok) return 'admin';
  return resolveUploadCallerWa(req) ? 'customer' : null;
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
        error: 'Nomor WhatsApp wajib diisi sebelum mengunggah berkas.',
        hint: 'Isi nomor WhatsApp pada formulir, lalu unggah berkas.',
      });
    }
    const env = getEnv();
    if (!env.driveEnabled) {
      return res.status(503).json({ error: 'Google Drive belum aktif di server.', drive: false });
    }
    const sessionId = crypto.randomBytes(8).toString('hex');
    // `intent` memberi tahu finalize apakah berkas boleh langsung dipakai
    // sebagai lampiran pesanan baru (pesanan yang belum dibuat).
    const token = createUploadToken(sessionId, caller, resolveUploadCallerWa(req) ?? '');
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

    // Kuota per nomor. Tanpa batas, nomor valid mana pun bisa memakai folder
    // Drive studio sebagai tempat penyimpanan gratis. Admin tidak dibatasi.
    if (tokenData.caller === 'customer') {
      const owner = tokenData.ownerWa || 'tanpa-nomor';
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const usage = await storeRepo
        .getUploadUsage(owner, since)
        .catch(() => ({ count: 0, bytes: 0 }));
      if (usage.count >= UPLOAD_QUOTA_PER_HOUR || usage.bytes + fileSize > UPLOAD_BYTES_PER_HOUR) {
        return res.status(429).json({
          error: 'Batas unggahan per jam tercapai. Coba lagi nanti atau hubungi studio lewat WhatsApp.',
          quota: { maxFiles: UPLOAD_QUOTA_PER_HOUR, maxBytes: UPLOAD_BYTES_PER_HOUR, used: usage },
        });
      }
    }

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
        owner_wa: tokenData.caller === 'admin' ? 'admin' : tokenData.ownerWa || 'tanpa-nomor',
        claimable_until:
          tokenData.caller === 'customer'
            ? new Date(Date.now() + UPLOAD_CLAIM_WINDOW_MS).toISOString()
            : null,
      });
      const signed = `/api/upload/${saved.code}?t=${uploadFileAccessToken(saved.code)}`;
      // Berkas unggahan pelanggan ditandai "belum terpakai" selama
      // UPLOAD_CLAIM_WINDOW_MS. Selama jendela itu ia boleh dipakai pada
      // pesanan BARU (pesanan yang belum ada saat berkas diunggah). Setelah
      // jendela habis, berkas tidak bisa diklaim lagi — jadi penanda ini
      // bukan jalan bagi orang luar untuk menitipkan file selamanya; ia hanya
      // menutup jeda nyata antara "pilih berkas" dan "kirim pesanan".
      const claimable = tokenData.caller === 'customer';
      if (claimable) {
        await storeRepo
          .markUploadClaimable(saved.code, new Date(Date.now() + UPLOAD_CLAIM_WINDOW_MS).toISOString())
          .catch(() => undefined);
      }
      res.json({
        id: saved.id,
        code: saved.code,
        url: signed,
        proxyUrl: signed,
        name: saved.file_name,
        size: saved.size,
        mime: saved.mime,
        storage: 'drive',
        claimable,
        claimExpiresInMs: claimable ? UPLOAD_CLAIM_WINDOW_MS : 0,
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
    // 503 (bukan 404) bila Drive tidak dikonfigurasi: ini kondisi server, bukan
    // "berkas hilang". Sebelumnya kondisi ini jatuh ke 502 "gagal mengambil dari
    // Drive" dan dikira gangguan Google. Diuji di lokal: env Drive kosong ->
    // /api/upload/:code bertanda tangan dijawab 502, menyesatkan saat debug.
    if (!getEnv().driveEnabled) {
      return res.status(503).send('Penyimpanan berkas belum dikonfigurasi.');
    }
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
    } catch (err) {
      // Jangan telan alasannya: tanpa log ini, 502 di produksi tidak bisa
      // dibedakan antara Drive mati, file dicabut izinnya, atau konfigurasi salah.
      logger.error('upload gagal streaming dari Drive', {
        fields: {
          code,
          drive_file_id: upload.drive_file_id,
          error: err instanceof Error ? err.message : String(err),
        },
      });
      res.status(502).send('Gagal mengambil file dari Google Drive.');
    }
  });
}
