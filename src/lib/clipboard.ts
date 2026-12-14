/**
 * Satu jalur untuk menyalin teks ke clipboard.
 *
 * KENAPA ADA: pola `await navigator.clipboard.writeText(...)` ditulis ulang di
 * 12 tempat. Sembilan sudah menangani kegagalan dengan benar, tiga menelannya
 * diam-diam (`catch {}`) — pengguna menekan tombol, tidak terjadi apa-apa, dan
 * tidak ada petunjuk bahwa browser menolak akses clipboard. Itu persis jenis
 * "terlihat bekerja padahal tidak" yang harus dihilangkan.
 *
 * Tambahan yang tidak dimiliki salinan lama:
 * - `navigator.clipboard` tidak ada di sebagian browser/webview lama, dan
 *   penolakan izinnya asinkron. Keduanya dulu berakhir sebagai TypeError yang
 *   ditelan `catch {}`.
 * - Halaman non-HTTPS tidak mendapat `navigator.clipboard` sama sekali.
 * - Ada cadangan `document.execCommand('copy')` supaya tombol salin tetap
 *   berfungsi di lingkungan terbatas.
 *
 * Fungsi ini TIDAK pernah melempar: pemanggil selalu mendapat `false` dan
 * wajib memberi tahu pengguna. Diamnya bukan pilihan.
 */

export type CopyFailureReason = 'unsupported' | 'denied' | 'unknown';

export interface CopyResult {
  ok: boolean;
  /** Diisi hanya bila `ok` false. */
  reason?: CopyFailureReason;
}

function copyWithSelection(text: string): boolean {
  // Cadangan terakhir. `execCommand` sudah usang tetapi masih satu-satunya jalur
  // di webview lama; kegagalannya dilaporkan, bukan ditelan.
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = text;
    // Tidak boleh memicu zoom di iOS.
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<CopyResult> {
  if (!text) return { ok: false, reason: 'unknown' };

  const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;

  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return { ok: true };
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      // `NotAllowedError` = izin ditolak/dokumen tidak fokus.
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        // Masih ada harapan lewat cadangan; jangan langsung menyerah.
        if (copyWithSelection(text)) return { ok: true };
        return { ok: false, reason: 'denied' };
      }
      if (copyWithSelection(text)) return { ok: true };
      return { ok: false, reason: 'unknown' };
    }
  }

  if (copyWithSelection(text)) return { ok: true };
  return { ok: false, reason: 'unsupported' };
}

/**
 * Pesan siap tampil untuk pengguna saat penyalinan gagal.
 *
 * Dipisah dari `copyText` supaya UI tetap konsisten: satu kasus gagal = satu
 * kalimat, bukan 12 variasi ("Browser menolak clipboard.", "Gagal menyalin.",
 * "Clipboard ditolak browser.", ...).
 */
export function copyFailureMessage(what: string, result: CopyResult): string {
  if (result.reason === 'unsupported') {
    return `Browser ini tidak mendukung penyalinan otomatis. Salin ${what} secara manual.`;
  }
  if (result.reason === 'denied') {
    return `Browser menolak akses clipboard. Salin ${what} secara manual.`;
  }
  return `Gagal menyalin ${what}. Salin secara manual.`;
}
