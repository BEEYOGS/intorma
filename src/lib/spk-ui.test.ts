/**
 * Penjaga integrasi UI SPK Cerdas.
 *
 * Mesin murni (spk-intelligence.ts) hanya berguna bila benar-benar dipasang di
 * Studio & SPK dan panel workflow. Tes ini membaca sumber sebagai kebenaran
 * agar penghapusan wiring gagal sebelum masuk produksi.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const baca = (rel: string) =>
  readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');

test('Studio & SPK memasang triage risiko, aksi cerdas, dan rekomendasi desainer', () => {
  const studio = baca('src/pages/admin/AdminStudioPage.tsx');
  assert.match(studio, /analisisAntreanSpk\(/);
  assert.match(studio, /analisisSpk\(/);
  assert.match(studio, /SPK Cerdas/);
  assert.match(studio, /Prioritas penanganan/);
  assert.match(studio, /jalankanAksiCerdas/);
  assert.match(studio, /assignDesigner/);
  assert.match(studio, /Tugaskan \$\{smartAssign\.nama\}/);
  assert.match(studio, /Analisis SPK Cerdas/);
  assert.match(studio, /Faktor risiko/);
  assert.match(studio, /Checklist SPK/);
  assert.match(
    studio,
    /insightByCode\.get\(b\.code\)\?\.risiko/,
    'urutan cerdas harus memakai skor risiko dari mesin',
  );
  assert.match(studio, /proofStatusByCode/);
});

test('WorkflowPanel menampilkan saran cerdas, gerbang tahap, dan riwayat tahap', () => {
  const panel = baca('src/components/ui/WorkflowPanel.tsx');
  assert.match(panel, /analisisSpk\(/);
  assert.match(panel, /cekGerbangTahapSpk\(/);
  assert.match(panel, /Saran cerdas/);
  assert.match(panel, /Riwayat tahap/);
  assert.match(panel, /order\.workflow\?\.history/);
  assert.match(panel, /designStageLabel\(event\.to\)/);
  assert.match(panel, /designStageLabel\(event\.from\)/);
  assert.match(
    panel,
    /\[order\.code, order\.workflow\?\.updated_at\]/,
    'form lokal wajib sinkron saat workflow diubah dari luar panel',
  );
});

test('mesin SPK terpasang di kartu Studio, panel detail, dan WorkflowPanel', () => {
  const studio = baca('src/pages/admin/AdminStudioPage.tsx');
  assert.match(studio, /susunItemMesinSpk\(/);
  assert.match(studio, /SPK_STAGE_LABEL\[mesin\.tahap\]/);
  assert.match(studio, /Tahap SPK/);
  assert.match(studio, /Mesin SPK/);
  assert.match(studio, /Gerbang SPK/);
  assert.match(studio, /role="progressbar"/);

  const panel = baca('src/components/ui/WorkflowPanel.tsx');
  assert.match(panel, /susunItemMesinSpk\(/);
  assert.match(panel, /SPK_STAGE_LABEL\[mesin\.tahap\]/);
  assert.match(panel, /Tahap SPK kanonik/);
  assert.match(panel, /Gerbang SPK/);
  assert.match(panel, /role="progressbar"/);
});

test('daftar SPK memakai track grid yang boleh menyusut (tanpa overflow horizontal)', () => {
  const studio = baca('src/pages/admin/AdminStudioPage.tsx');
  assert.match(
    studio,
    /grid grid-cols-1 gap-3 p-3 lg:grid-cols-2/,
    'grid tanpa kolom dasar memakai track auto = min-content dan meluber di 320/390px',
  );
  assert.match(
    studio,
    /<article key=\{order\.code\} className="min-w-0 /,
    'kartu SPK harus boleh menyusut di bawah min-content isinya',
  );
});

test('tidak ada h1 tambahan di halaman Studio & SPK', () => {
  const studio = baca('src/pages/admin/AdminStudioPage.tsx');
  assert.equal(/<h1(?:\s|>)/.test(studio), false);
});
