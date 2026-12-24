/**
 * Helper penyamaran PII (telepon & email) untuk halaman publik / lacak / nota.
 */
export function maskPhone(raw: string | null | undefined): string {
  const digits = String(raw ?? '').replace(/\D+/g, '');
  if (!digits) return '-';
  if (digits.length <= 5) return '*'.repeat(digits.length);
  const head = digits.slice(0, 4);
  const tail = digits.slice(-3);
  return `${head}${'*'.repeat(Math.max(3, digits.length - 7))}${tail}`;
}

export function maskEmail(raw: string | null | undefined): string {
  const email = String(raw ?? '').trim();
  const at = email.indexOf('@');
  if (at <= 0 || at === email.length - 1) return '-';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length <= 2) return `${local[0]}*@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, Math.max(2, local.length - 2)))}@${domain}`;
}
