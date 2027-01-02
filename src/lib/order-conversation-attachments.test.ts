/**
 * Penjaga UI lampiran percakapan pesanan (`OrderConversation`).
 *
 * Mengunci perilaku yang hanya terlihat di browser saat pengukuran 320–1280px:
 * area sentuh lampiran >= 44px, label ARIA eksplisit, pesan lampiran-saja bisa
 * dikirim, dan pratinjau gambar yang gagal dimuat tidak bocor sebagai img rusak.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = fs.readFileSync(
  path.join(root, 'src', 'components', 'ui', 'OrderConversation.tsx'),
  'utf8',
);
const apiSource = fs.readFileSync(path.join(root, 'src', 'lib', 'api.ts'), 'utf8');

test('kartu lampiran pesanan: unduhan bertanda tangan, ARIA eksplisit, pratinjau gagal disembunyikan', () => {
  const start = source.indexOf('function MessageAttachmentCard');
  assert.ok(start >= 0, 'MessageAttachmentCard harus ada di OrderConversation.tsx');
  const card = source.slice(start, source.indexOf('\nexport function OrderConversation', start));

  assert.match(card, /target="_blank"/);
  assert.match(card, /rel="noopener noreferrer"/);
  assert.match(
    card,
    /aria-label=\{`Unduh \$\{attachment\.name\} \(\$\{formatFileSize\(attachment\.size\)\}\)`\}/,
    'tautan unduhan wajib punya aria-label yang menyebut nama dan ukuran',
  );
  assert.match(card, /min-h-11/, 'tautan unduhan minimal 44px');
  assert.match(card, /onError=\{\(\) => setPreviewBroken\(true\)\}/, 'img wajib punya onError');
  assert.match(card, /!previewBroken/, 'pratinjau harus disembunyikan saat gagal dimuat');
  assert.match(card, /Pratinjau tidak tersedia/);
  assert.doesNotMatch(
    card.slice(card.indexOf('Pratinjau tidak tersedia') - 120, card.indexOf('Pratinjau tidak tersedia')),
    /text-\[var\(--text-muted\)\]/,
    'teks fallback di dalam bubble wajib mewarisi warna bubble (kontras), bukan text-muted',
  );
});

test('kontrol lampiran punya area sentuh 44px dan label', () => {
  const attachBtn = source.slice(
    source.indexOf('aria-label="Lampirkan berkas"'),
    source.indexOf('aria-label="Lampirkan berkas"') + 420,
  );
  assert.match(attachBtn, /size-9/, 'tombol lampirkan 36px visual');
  assert.match(attachBtn, /before:-inset-1/, 'diperluas 4px tiap sisi = 44px');

  const removeBtn = source.slice(
    source.indexOf('aria-label={`Buang lampiran ${attachment.name}`}'),
    source.indexOf('aria-label={`Buang lampiran ${attachment.name}`}') + 420,
  );
  assert.match(removeBtn, /size-9/);
  assert.match(removeBtn, /before:-inset-1/);

  assert.match(
    source,
    /className="min-h-11"/,
    'tombol Kirim wajib 44px karena dipakai mengirim pesan lampiran-saja',
  );
  assert.match(source, /htmlFor=\{attachInputId\}/, 'input file harus punya label');
  assert.match(source, /tabIndex=\{-1\}/, 'input file tersembunyi tidak boleh menjadi perangkap Tab ganda');
});

test('pesan lampiran-saja terkirim bersama kode lampiran ke API', () => {
  const submit = source.slice(source.indexOf('const handleSubmit'), source.indexOf('const useTemplate'));
  assert.match(
    submit,
    /api\.sendOrderMessage\(order\.code, body, customerWa, pending\?\.code\)/,
    'kode lampiran hasil unggah harus diteruskan ke sendOrderMessage',
  );
  assert.match(
    submit,
    /if \(!pending\) \{\s*const validation = messageBodyError\(draft\)/,
    'validasi teks hanya berlaku bila tidak ada lampiran (lampiran-saja boleh)',
  );
  assert.match(
    source,
    /disabled=\{\(!attachment && draft\.trim\(\)\.length < 2\) \|\| attaching\}/,
    'tombol Kirim aktif bila ada lampiran walau teks kosong',
  );
  assert.match(
    apiSource,
    /sendOrderMessage: \(code: string, body: string, customerWa\?: string, attachmentCode\?: string\)/,
  );
  assert.match(
    apiSource,
    /body: JSON\.stringify\(\{ body, \.\.\.\(attachmentCode \? \{ attachmentCode \} : \{\}\) \}\)/,
  );
});

test('unggahan yang selesai setelah pindah pesanan tidak menempel ke percakapan baru', () => {
  assert.match(source, /uploadGenRef\.current \+= 1/, 'generasi unggahan direset saat ganti pesanan');
  assert.match(
    source,
    /if \(uploadGenRef\.current !== generation \|\| activeCodeRef\.current !== startedFor\) return;/,
    'hasil unggahan basi harus dibuang',
  );
});

test('bubble memakai token kontras tema untuk pesan sendiri', () => {
  assert.match(
    source,
    /rounded-md bg-\[var\(--v2-bg-button-contrast\)\] text-\[var\(--v2-text-inverse\)\]/,
    'bubble milik sendiri wajib memakai --v2-text-inverse di atas --v2-bg-button-contrast',
  );
});
