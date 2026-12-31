/**
 * Helper opsional PostHog (privacy-safe) & Cloudinary (master vs preview)
 * sesuai `rekomendasi-api-in-torma.md` §3.
 *
 * Prinsip:
 * - PostHog: menyensor field sensitif (email, telepon, alamat, token, password)
 *   agar analitik funnel tetap proporsional dan aman.
 * - Cloudinary: tidak pernah menimpa URL file master cetak; hanya membuat URL
 *   thumbnail/preview terpisah.
 */
const PII_KEY_RE = /(phone|wa|whatsapp|email|address|alamat|password|secret|token|cookie|ktp|nik)/i;

export function sanitizePostHogProperties(
  props: Record<string, unknown>,
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props ?? {})) {
    if (PII_KEY_RE.test(key)) continue;
    if (typeof value === 'string') {
      out[key] = value.slice(0, 200);
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = value;
    } else if (typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

export function isPostHogConfigured(): boolean {
  return Boolean((process.env.POSTHOG_API_KEY ?? '').trim());
}

export function isCloudinaryConfigured(): boolean {
  return Boolean((process.env.CLOUDINARY_CLOUD_NAME ?? '').trim());
}

/**
 * Buat URL preview teroptimasi Cloudinary tanpa menyentuh file master produksi.
 * Mengembalikan `null` jika `CLOUDINARY_CLOUD_NAME` belum diset atau `publicId` tidak aman.
 */
export function buildCloudinaryPreviewUrl(
  publicId: string,
  options: { width?: number; quality?: 'auto' | 'good' | 'eco' } = {},
): string | null {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME ?? '').trim();
  if (!cloudName || !/^[a-zA-Z0-9_-]+$/.test(cloudName)) return null;
  const cleanId = String(publicId ?? '').replace(/^\/+/, '').trim();
  if (!cleanId || cleanId.includes('..') || !/^[a-zA-Z0-9/_.-]+$/.test(cleanId)) return null;
  const width = Math.max(120, Math.min(1600, Math.round(options.width ?? 640)));
  const quality = options.quality === 'eco' ? 'q_auto:eco' : options.quality === 'good' ? 'q_auto:good' : 'q_auto';
  return `https://res.cloudinary.com/${cloudName}/image/upload/f_auto,${quality},w_${width},c_limit/${cleanId}`;
}
