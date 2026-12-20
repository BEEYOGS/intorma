import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Tes ini menjaga dua bug yang LOLOS dari seluruh 373 tes sebelumnya karena
// tidak ada tes yang memeriksa "halaman ini memakai composer menempel" dan
// "respons error menyebut alasan yang benar". Keduanya baru ketemu saat UI
// dibuka di browser 390px, bukan lewat tes.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const chatWorkspaceSource = fs.readFileSync(
  path.join(root, 'src', 'components', 'chat', 'ChatWorkspace.tsx'),
  'utf8',
);
const appSource = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
const driveSource = fs.readFileSync(path.join(root, 'server', 'routes', 'drive.ts'), 'utf8');

test('navigasi bawah disembunyikan di setiap URL halaman percakapan', () => {
  // RouteSwitch me-render ChatPage untuk DUA path: `/chat*` dan `/pesan`.
  // Dulu hanya `/chat` yang diperiksa, sehingga di `/pesan` nav bawah menutupi
  // kolom tulis dan tombol kirim (terbukti di render 390px).
  const routeSource = appSource;
  assert.match(routeSource, /path === '\/chat'/, 'RouteSwitch harus merender ChatPage di /chat');
  assert.match(routeSource, /path === '\/pesan'/, 'RouteSwitch harus merender ChatPage di /pesan');

  const navGuard = appSource.slice(appSource.indexOf('const showMobileBottomNav'));
  const guard = navGuard.slice(0, navGuard.indexOf(';'));
  assert.match(guard, /rawPath\.startsWith\('\/chat'\)/, 'penjaga harus menyembunyikan nav di /chat');
  assert.match(
    guard,
    /rawPath === '\/pesan'/,
    'penjaga harus menyembunyikan nav di /pesan juga, bukan hanya /chat',
  );
});

test('berkas lampiran yang tidak bisa diambil menghormati kondisi Drive belum dikonfigurasi', () => {
  // Sebelumnya kondisi ini jatuh ke catch dan dijawab 502 "gagal mengambil dari
  // Google Drive", menyesatkan saat debug. Sekarang 503 dengan pesan sendiri.
  assert.match(
    driveSource,
    /if \(!getEnv\(\)\.driveEnabled\) \{\s*return res\.status\(503\)/,
    '/api/upload/:code harus membalas 503 saat Drive belum dikonfigurasi',
  );
});

test('kegagalan streaming berkas dicatat alasannya, bukan ditelan', () => {
  const marker = "logger.error('upload gagal streaming dari Drive'";
  const idx = driveSource.indexOf(marker);
  assert.ok(idx > 0, 'kegagalan streaming harus dicatat lewat logger');
  const catchBlock = driveSource.slice(idx, idx + 320);
  assert.doesNotMatch(catchBlock, /console\.error/, 'jangan pakai console.error mentah');
  assert.match(
    catchBlock,
    /err instanceof Error \? err\.message : String\(err\)/,
    'log harus memuat pesan error aslinya',
  );
});

test('pratinjau lampiran yang gagal dimuat disembunyikan, bukan dibiarkan rusak', () => {
  // Dulu <img> dirender apa pun hasilnya, sehingga teks alt "Pratinjau <nama>"
  // tampil sebagai teks rusak bergaris aksen setiap kali berkas tidak bisa
  // diambil. Tes ini menggigit perubahan itu: tanpa onError, gambar rusak
  // kembali dan tidak ada yang menangkapnya.
  const card = chatWorkspaceSource.slice(chatWorkspaceSource.indexOf('function MessageAttachmentCard'));
  const body = card.slice(0, card.indexOf('\n}'));
  assert.match(body, /onError=\{\(\) => setPreviewBroken\(true\)\}/, 'img harus punya onError');
  assert.match(body, /!previewBroken/, 'pratinjau harus disembunyikan saat gagal dimuat');
  assert.match(
    body,
    /Pratinjau tidak tersedia/,
    'harus ada pesan pengganti yang jujur, bukan teks alt yang bocor',
  );
});
