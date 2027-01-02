/**
 * Mengunci perilaku `copyText` — terutama jalur gagal yang dulu diam.
 *
 * Yang dijaga (semua terukur, bukan kira-kira):
 * - `writeText` berhasil            -> ok
 * - `NotAllowedError` + cadangan    -> ok (jangan menyerah terlalu cepat)
 * - `NotAllowedError` tanpa cadangan-> gagal dengan alasan 'denied'
 * - `navigator.clipboard` tidak ada -> 'unsupported', bukan TypeError
 * - teks kosong                     -> gagal, tidak menyentuh clipboard
 * - penolakan izin TIDAK boleh      -> melempar ke pemanggil
 *
 * `document`/`navigator` disuntikkan lewat `globalThis` agar tes ini jalan di
 * Node tanpa DOM sungguhan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyText, copyFailureMessage } from './clipboard';

function withEnv(
  { clipboard, execCommand }: { clipboard?: unknown; execCommand?: (() => boolean) | undefined },
  run: () => Promise<void>,
) {
  const originalNavigator = globalThis.navigator;
  const originalDocument = (globalThis as { document?: unknown }).document;

  Object.defineProperty(globalThis, 'navigator', {
    value: clipboard === undefined ? {} : { clipboard },
    configurable: true,
  });

  const body = { appendChild: () => {}, removeChild: () => {} };
  Object.defineProperty(globalThis, 'document', {
    value: {
      body,
      createElement: () => ({
        style: {} as Record<string, string>,
        setAttribute: () => {},
        select: () => {},
        setSelectionRange: () => {},
        value: '',
      }),
      execCommand: execCommand ?? (() => false),
    },
    configurable: true,
  });

  return run().finally(() => {
    Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true });
  });
}

test('writeText berhasil -> ok', async () => {
  const written: string[] = [];
  await withEnv(
    { clipboard: { writeText: async (t: string) => void written.push(t) }, execCommand: () => false },
    async () => {
      const result = await copyText('INT-010125001');
      assert.equal(result.ok, true);
      assert.deepEqual(written, ['INT-010125001']);
    },
  );
});

test('izin ditolak TIDAK boleh melempar dan dilaporkan sebagai denied', async () => {
  await withEnv(
    {
      clipboard: {
        writeText: async () => {
          const err = new Error('denied');
          err.name = 'NotAllowedError';
          throw err;
        },
      },
      execCommand: () => false,
    },
    async () => {
      const result = await copyText('kode');
      assert.equal(result.ok, false);
      assert.equal(result.reason, 'denied');
    },
  );
});

test('izin ditolak tetapi cadangan berhasil -> tetap ok', async () => {
  await withEnv(
    {
      clipboard: {
        writeText: async () => {
          const err = new Error('denied');
          err.name = 'NotAllowedError';
          throw err;
        },
      },
      execCommand: () => true,
    },
    async () => {
      const result = await copyText('kode');
      assert.equal(result.ok, true, 'cadangan execCommand harus dicoba sebelum menyerah');
    },
  );
});

test('navigator.clipboard tidak ada -> unsupported, bukan TypeError', async () => {
  await withEnv({ clipboard: undefined, execCommand: () => false }, async () => {
    const result = await copyText('kode');
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'unsupported');
  });
});

test('teks kosong gagal tanpa menyentuh clipboard', async () => {
  let touched = false;
  await withEnv(
    { clipboard: { writeText: async () => void (touched = true) }, execCommand: () => false },
    async () => {
      const result = await copyText('');
      assert.equal(result.ok, false);
      assert.equal(touched, false);
    },
  );
});

test('pesan gagal menyebut apa yang harus disalin manual', async () => {
  assert.match(
    copyFailureMessage('kode pesanan', { ok: false, reason: 'denied' }),
    /kode pesanan.*manual/i,
  );
  assert.match(
    copyFailureMessage('tautan', { ok: false, reason: 'unsupported' }),
    /tidak mendukung.*tautan/i,
  );
  assert.match(copyFailureMessage('nomor VA', { ok: false, reason: 'unknown' }), /Gagal menyalin nomor VA/i);
});

/**
 * Tidak boleh ada komponen yang memanggil `navigator.clipboard` langsung.
 *
 * Alasannya bukan gaya penulisan: 12 salinan pola ini membuat 3 di antaranya
 * lupa menangani kegagalan, dan 1 lagi (`void navigator.clipboard?.writeText`
 * lalu toast "disalin") bahkan selalu melaporkan sukses. Satu jalur = satu
 * tempat yang perlu benar.
 *
 * Dikecualikan: berkas ini sendiri dan clipboard.ts (implementasinya).
 */
test('tidak ada komponen yang memakai navigator.clipboard langsung', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const offenders: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      if (entry.name === 'clipboard.ts' || entry.name === 'clipboard.test.ts') continue;
      const source = fs.readFileSync(full, 'utf8');
      // Pemakaian nyata, bukan penyebutan di komentar.
      const lines = source.split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/navigator\.clipboard/.test(line) && !/^\s*(\*|\/\/)/.test(line)) {
          offenders.push(`${path.relative(root, full)}:${i + 1}`);
        }
      });
    }
  };
  walk(path.join(root, 'src'));
  walk(path.join(root, 'app'));

  assert.deepEqual(
    offenders,
    [],
    `pakai copyText() dari src/lib/clipboard.ts, bukan navigator.clipboard langsung:\n${offenders.join('\n')}`,
  );
});

/**
 * Toast sukses tidak boleh muncul tanpa memeriksa hasil penyalinan.
 *
 * Bug nyata yang dijaga (`WorkflowPanel.tsx`): `void navigator.clipboard?.
 * writeText(url); showToast('disalin', 'success');` — pesan sukses tampil
 * bahkan ketika API tidak ada atau izinnya ditolak.
 */
test('setiap pemanggilan copyText diperiksa hasilnya', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const unchecked: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.tsx?$/.test(entry.name) || /\.test\./.test(entry.name)) continue;
      if (entry.name === 'clipboard.ts') continue;
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/\bcopyText\(/.test(line) && !/^\s*(\*|\/\/|import)/.test(line)) {
          // Pola benar: `const result = await copyText(...)`. Pola salah:
          // `await copyText(...)` yang hasilnya dibuang, atau `void copyText(`.
          if (!/(=|return)\s.*copyText\(/.test(line)) {
            unchecked.push(`${path.relative(root, full)}:${i + 1}: ${line.trim()}`);
          }
        }
      });
    }
  };
  walk(path.join(root, 'src'));
  walk(path.join(root, 'app'));

  assert.deepEqual(
    unchecked,
    [],
    `hasil copyText() harus disimpan lalu diperiksa (result.ok):\n${unchecked.join('\n')}`,
  );
});
