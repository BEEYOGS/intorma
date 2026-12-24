/**
 * Standar penamaan folder kerja Google Drive / lokal untuk setiap SPK.
 *
 * Format konsisten: `{customer_name} {designer_code}`.
 * Karakter yang dilarang filesystem/Drive dibuang dan spasi dirapikan.
 */

function sanitizeSegment(raw: string, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export function normalizeDesignerCode(raw: string | null | undefined): string {
  return sanitizeSegment(String(raw ?? ''), 20)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export function buildDriveFolderName(
  customerName: string | null | undefined,
  designerCode?: string | null | undefined,
): string {
  const name = sanitizeSegment(String(customerName ?? ''), 80) || 'TANPA NAMA';
  const code = normalizeDesignerCode(designerCode);
  return code ? `${name} ${code}` : name;
}
