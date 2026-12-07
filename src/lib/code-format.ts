/**
 * Format kode pesanan dipisah dari `codes.ts` supaya bisa diuji tanpa
 * menyentuh koneksi database. `codes.ts` tetap menjadi pintu masuk publik.
 */
export const CODE_PATTERN = /^INT-(\d{9,}|[A-Z0-9]{6})$/;

export function normalizeCode(input: string): string {
  const raw = input.trim().toUpperCase().replace(/\s+/g, "");
  const body = raw.replace(/^INT-?/, "");
  return `INT-${body.replace(/-/g, "")}`;
}

export function isValidCode(input: string): boolean {
  return CODE_PATTERN.test(normalizeCode(input));
}
