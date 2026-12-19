/**
 * Penyamaran nomor telepon untuk log teknis.
 *
 * Nomor telepon pelanggan tidak boleh bocor ke log. Modul ini menyediakan
 * fungsi penyamaran yang menyisakan beberapa digit terakhir saja, plus
 * deteksi nomor telepon di dalam teks bebas untuk disamarkan.
 */

const PHONE_RE = /(\+?\d[\d\s\-()]{6,}\d)/g;

export function maskPhone(value: string): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  const tail = digits.slice(-4);
  return `***${tail}`;
}

export function maskPhonesInText(text: string): string {
  if (!text) return text;
  return String(text).replace(PHONE_RE, (m) => maskPhone(m));
}

export function containsPhone(text: string): boolean {
  return PHONE_RE.test(String(text ?? ''));
}
