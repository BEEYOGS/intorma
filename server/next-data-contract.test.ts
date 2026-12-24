/**
 * Kontrak data antara halaman/Route Handler Next.js dan model domain di src/lib/types.ts.
 *
 * Banyak halaman Next.js mewarisi nama field model lama (`service_name`, `note`,
 * `specs`, `total`, `payment_status: 'verified'`). Penjaga ini memastikan halaman
 * dan API memakai field yang benar-benar dikirim store, sehingga tombol/admin tidak
 * gagal diam-diam saat runtime.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

test('halaman Next memakai service_label dan avgPrice, bukan field Order lama', () => {
  for (const rel of [
    'app/admin/deadline/page.tsx',
    'app/admin/pembayaran/page.tsx',
    'app/admin/studio/page.tsx',
    'app/portal/page.tsx',
  ]) {
    const src = read(rel);
    assert.ok(!/\.service_name\b/.test(src), `${rel} masih membaca service_name`);
    assert.match(src, /\bservice_label\b/, `${rel} harus menampilkan service_label`);
  }
  const analitik = read('app/admin/analitik/page.tsx');
  assert.ok(!/\bavgOrderValue\b/.test(analitik), 'analitik tidak boleh memakai avgOrderValue');
  assert.match(analitik, /metrics\.avgPrice/);

  const csv = read('src/lib/csv-roster.ts');
  assert.ok(!/\bservice_name\b/.test(csv), 'CSV roster tidak boleh memakai service_name');
  assert.match(csv, /\bo\.service_label\b/);
});

test('computePaymentBalance Next menerima total dari Order.price', () => {
  for (const rel of [
    'app/admin/analitik/page.tsx',
    'app/admin/owner/page.tsx',
    'app/admin/page.tsx',
    'app/admin/pembayaran/page.tsx',
    'app/admin/pesanan/[code]/page.tsx',
    'app/nota/[kode]/page.tsx',
    'app/api/admin/orders/[code]/export/route.ts',
  ]) {
    const src = read(rel);
    assert.ok(
      !/computePaymentBalance\((?:order|o)\)/.test(src),
      `${rel} masih mengirim Order langsung ke computePaymentBalance`,
    );
    assert.match(
      src,
      /computePaymentBalance\(\{\s*total:\s*(?:order|o)\.price/,
      `${rel} harus memetakan Order.price ke total pembayaran`,
    );
  }
});

test('nota Next menampilkan service_label dan brief pelanggan, bukan field lama', () => {
  const src = read('app/nota/[kode]/page.tsx');
  assert.ok(!/\bservice_name\b/.test(src), 'nota masih memakai service_name');
  assert.ok(!/\border\.note\b/.test(src), 'nota masih memakai order.note');
  assert.match(src, /order\.service_label/);
  assert.match(src, /order\.brief/);
});

test('aksi pelunasan Next mengirim payment_status approved yang diterima skema', () => {
  const schema = read('server/lib/request-schemas.ts');
  assert.match(schema, /payment_status:\s*z\.enum\(\[[^\]]*'approved'/, 'skema harus menerima approved');
  for (const rel of [
    'app/admin/pembayaran/page.tsx',
    'app/admin/pesanan/[code]/page.tsx',
    'app/api/admin/orders/bulk/route.ts',
  ]) {
    const src = read(rel);
    assert.ok(
      !/payment_status:\s*'verified'/.test(src),
      `${rel} masih mengirim payment_status 'verified' yang ditolak skema`,
    );
  }
  assert.match(
    read('app/api/admin/orders/bulk/route.ts'),
    /payment_status:\s*'approved'/,
    'bulk mark_paid harus memakai payment_status approved',
  );
});

test('API promo Next memetakan flat ke fixed dan menyimpan deskripsi', () => {
  const src = read('app/api/admin/promos/route.ts');
  assert.match(src, /d\.type === 'flat' \? 'fixed' : 'percent'/, 'tipe flat harus dipetakan ke fixed');
  assert.match(src, /description:\s*`Diskon kode \$\{d\.code\}`/, 'promo wajib punya deskripsi');
});

test('API layanan Next membentuk Service lengkap dan memetakan field lama', () => {
  const create = read('app/api/admin/services/route.ts');
  for (const field of [
    'unit_label: d.unit',
    'min_price:',
    'min_qty:',
    'max_qty:',
    'round_to:',
    'min_area_m2:',
    'requires_file:',
    'sort:',
    'price_note:',
    'option_groups:',
  ]) {
    assert.ok(create.includes(field), `createService harus mengisi ${field}`);
  }
  assert.ok(!/\boptions:\s*\[\]/.test(create), 'tidak boleh ada field options lama');
  assert.match(create, /normalizePricingModel\(d\.pricing_model\)/);

  const patch = read('app/api/admin/services/[id]/route.ts');
  assert.match(patch, /unit_label:\s*unit/, 'field unit harus dipetakan ke unit_label');
  assert.match(
    patch,
    /pricing_model:\s*normalizePricingModel\(pricing_model\)/,
    'pricing_model lama harus dinormalisasi',
  );
});

test('duplikat pesanan Next memakai kontrak createOrder saat ini', () => {
  const src = read('app/api/admin/orders/[code]/duplicate/route.ts');
  assert.ok(!/\bservice_id:\s*existing\.service_id/.test(src), 'masih memakai input service_id lama');
  assert.ok(!/\bnote:\s*existing\.note/.test(src), 'masih memakai input note lama');
  assert.ok(!/\bspecs:\s*existing\.specs/.test(src), 'masih memakai input specs lama');
  assert.match(src, /getServices\(true\)/);
  assert.match(src, /createOrder\(\{\s*service,/, 'createOrder harus menerima objek service');
  assert.match(src, /brief:\s*existing\.brief/);
  assert.match(src, /total:\s*existing\.price/);
});

test('fallback kotak masuk bertipe InboxThread[] agar total unread dapat dihitung', () => {
  const nextRoute = read('app/api/inbox/route.ts');
  const expressRoute = read('server/routes/inbox.ts');
  assert.match(nextRoute, /\.catch\(\(\): InboxThread\[\] => \[\]\)/);
  assert.match(expressRoute, /logger\.swallow<InboxThread\[\]>\(\[\]/);
});

test('snapshot penawaran route pesanan bertipe QuoteSnapshot | null', () => {
  assert.match(read('server/routes/orders.ts'), /let snapshot: QuoteSnapshot \| null = null;/);
});
