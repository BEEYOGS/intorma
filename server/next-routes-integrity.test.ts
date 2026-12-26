/**
 * Penjaga integritas rute & keamanan Next.js App Router sebelum cutover produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const appDir = path.join(root, 'app');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

test('halaman inti publik dan admin Next.js tersedia lengkap', () => {
  const required = [
    'page.tsx',
    'katalog/page.tsx',
    'kalkulator/page.tsx',
    'order/page.tsx',
    'lacak/page.tsx',
    'portal/page.tsx',
    'pesan/page.tsx',
    'ulasan/page.tsx',
    'faq/page.tsx',
    'download/page.tsx',
    'penawaran/page.tsx',
    'ukuran/page.tsx',
    'jam-buka/page.tsx',
    'estimasi-kilat/page.tsx',
    'loyalitas/page.tsx',
    'pajak/page.tsx',
    'preflight/page.tsx',
    'paket/page.tsx',
    'panduan-desain/page.tsx',
    'merch/page.tsx',
    'nota-ncr/page.tsx',
    'alat/page.tsx',
    'jadwal-ambil/page.tsx',
    'referral/page.tsx',
    'promo-musiman/page.tsx',
    'penawaran-cepat/page.tsx',
    'bandingkan-paket/page.tsx',
    'rekomendasi/page.tsx',
    'nota/[kode]/page.tsx',
    'acc/[token]/page.tsx',
    'track/[token]/page.tsx',
    'admin/page.tsx',
    'admin/owner/page.tsx',
    'admin/engine/page.tsx',
    'admin/autopilot/page.tsx',
    'admin/milestone-200/page.tsx',
    'admin/login/page.tsx',
    'admin/studio/page.tsx',
    'admin/studio-desainer/page.tsx',
    'admin/deadline/page.tsx',
    'admin/template-wa/page.tsx',
    'admin/hpp/page.tsx',
    'admin/grosir/page.tsx',
    'admin/kertas/page.tsx',
    'admin/sablon-uv/page.tsx',
    'admin/katalog-cetak/page.tsx',
    'admin/signage-pro/page.tsx',
    'admin/imposisi/page.tsx',
    'admin/plotter/page.tsx',
    'admin/shift/page.tsx',
    'admin/kalkulator-teknis/page.tsx',
    'admin/konversi/page.tsx',
    'admin/qr/page.tsx',
    'admin/pesanan/[code]/page.tsx',
    'admin/pembayaran/page.tsx',
    'admin/kasir/page.tsx',
    'admin/pelanggan/page.tsx',
    'admin/pesan/page.tsx',
    'admin/wa-inbox/page.tsx',
    'admin/wa-broadcast/page.tsx',
    'admin/wa-parser/page.tsx',
    'admin/desain/page.tsx',
    'admin/layanan/page.tsx',
    'admin/promo/page.tsx',
    'admin/ulasan/page.tsx',
    'admin/inventaris/page.tsx',
    'admin/vendor/page.tsx',
    'admin/lapangan/page.tsx',
    'admin/batch/page.tsx',
    'admin/analitik/page.tsx',
    'admin/target/page.tsx',
    'admin/mesin/page.tsx',
    'admin/keuangan/page.tsx',
    'admin/kalender/page.tsx',
    'admin/sistem/page.tsx',
    'admin/pengaturan/page.tsx',
    'robots.ts',
    'sitemap.ts',
  ];
  const missing = required.filter((rel) => !existsSync(path.join(appDir, rel)));
  assert.deepEqual(missing, [], `halaman Next.js wajib hilang: ${missing.join(', ')}`);
});

test('tidak ada kebocoran secret pada prefix NEXT_PUBLIC_ di direktori app/', () => {
  const files = walk(appDir).filter((f) => /\.(ts|tsx)$/.test(f));
  const forbidden = /NEXT_PUBLIC_(DATABASE|SECRET|TOKEN|PASSWORD|MIDTRANS_SERVER|FONNTE|PRIVATE)/;
  const leaks: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    if (forbidden.test(src)) leaks.push(path.relative(root, file));
  }
  assert.deepEqual(leaks, [], `kebocoran NEXT_PUBLIC_ terdeteksi: ${leaks.join(', ')}`);
});

test('setiap Route Handler app/api mengekspor minimal satu HTTP method handler', () => {
  const apiFiles = walk(path.join(appDir, 'api')).filter((f) => f.endsWith('route.ts'));
  assert.ok(apiFiles.length >= 40, `jumlah API Route Handler terlalu sedikit: ${apiFiles.length}`);
  const missingExport: string[] = [];
  for (const file of apiFiles) {
    const src = readFileSync(file, 'utf8');
    if (!/export\s+(async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/.test(src)) {
      missingExport.push(path.relative(root, file));
    }
  }
  assert.deepEqual(missingExport, [], `route tanpa handler HTTP: ${missingExport.join(', ')}`);
});
