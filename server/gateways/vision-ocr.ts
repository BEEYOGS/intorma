/**
 * Adapter Google Cloud Vision OCR + parser draft roster jersey (`rekomendasi-api-in-torma.md` §2.5).
 *
 * Aturan wajib dari spesifikasi:
 * - Hasil OCR TIDAK PERNAH dianggap final atau langsung dicetak.
 * - Setiap respons selalu menyertakan `reviewRequired: true` untuk verifikasi operator.
 */
const VISION_ENDPOINT = 'https://vision.googleapis.com/v1/images:annotate';
const MAX_IMAGE_BASE64_BYTES = 4 * 1024 * 1024;

export interface ParsedRosterEntry {
  index: number;
  raw: string;
  name: string;
  number: string;
  size: string;
  needsReview: boolean;
  reason?: string;
}

export interface RosterOcrResult {
  ok: boolean;
  unconfigured?: boolean;
  reviewRequired: true;
  rawText: string;
  entries: ParsedRosterEntry[];
  error?: string;
}

const KNOWN_SIZES = new Set([
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '2XL',
  '3XL',
  '4XL',
  '5XL',
  'XXXL',
  'ALL',
  'KIDS',
]);

export function isVisionOcrConfigured(): boolean {
  return Boolean((process.env.GOOGLE_VISION_API_KEY ?? '').trim());
}

/**
 * Ekstraksi deterministik daftar nama/nomor/ukuran jersey dari teks mentah
 * (mis. "1. BUDI SANTOSO #10 L", "Andi 7 XL", "Raka - 99 - XXL").
 */
export function parseRosterLinesFromText(rawText: string): ParsedRosterEntry[] {
  const lines = String(rawText ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2)
    .slice(0, 200);

  const entries: ParsedRosterEntry[] = [];
  for (const raw of lines) {
    // Abaikan baris judul umum seperti "DAFTAR NAMA JERSEY"
    if (/^(daftar|list|roster|rekap|ukuran|nama|pesanan)\b/i.test(raw) && !/\d/.test(raw)) {
      continue;
    }
    let cleaned = raw.replace(/^\d{1,3}[.)]\s+/, '').trim();
    cleaned = cleaned.replace(/[|;,]+/g, ' ').replace(/\s*[-–—]\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const tokens = cleaned.split(' ').filter(Boolean);
    if (tokens.length === 0) continue;

    let size = '';
    let number = '';
    const nameTokens: string[] = [];

    for (const token of tokens) {
      const upper = token.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const numOnly = token.replace(/^#/, '');
      if (!size && KNOWN_SIZES.has(upper)) {
        size = upper === 'XXXL' ? '3XL' : upper === 'XXL' ? '2XL' : upper;
      } else if (!number && /^#?\d{1,3}$/.test(token) && Number(numOnly) >= 0 && Number(numOnly) <= 999) {
        number = numOnly;
      } else {
        nameTokens.push(token);
      }
    }

    const name = nameTokens.join(' ').trim();
    const reasons: string[] = [];
    if (!name) reasons.push('Nama punggung kosong');
    if (!number) reasons.push('Nomor belum terbaca');
    if (!size) reasons.push('Ukuran belum terdeteksi');
    if (name.length > 20) reasons.push('Nama terlalu panjang untuk punggung');

    entries.push({
      index: entries.length + 1,
      raw,
      name,
      number,
      size,
      needsReview: reasons.length > 0,
      ...(reasons.length > 0 ? { reason: reasons.join('; ') } : {}),
    });
  }
  return entries;
}

export async function extractRosterWithVisionOcr(imageBase64: string): Promise<RosterOcrResult> {
  const apiKey = (process.env.GOOGLE_VISION_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      ok: false,
      unconfigured: true,
      reviewRequired: true,
      rawText: '',
      entries: [],
      error: 'GOOGLE_VISION_API_KEY belum dikonfigurasi di server.',
    };
  }
  const cleanB64 = String(imageBase64 ?? '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
  if (!cleanB64) {
    return {
      ok: false,
      reviewRequired: true,
      rawText: '',
      entries: [],
      error: 'Data gambar base64 kosong.',
    };
  }
  const approxBytes = Math.floor((cleanB64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BASE64_BYTES) {
    return {
      ok: false,
      reviewRequired: true,
      rawText: '',
      entries: [],
      error: 'Ukuran gambar maksimal 4 MB untuk ekstraksi OCR.',
    };
  }

  try {
    const response = await fetch(`${VISION_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            image: { content: cleanB64 },
            features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
          },
        ],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const payload = (await response.json().catch(() => null)) as {
      responses?: Array<{
        fullTextAnnotation?: { text?: string };
        error?: { message?: string };
      }>;
      error?: { message?: string };
    } | null;
    const item = payload?.responses?.[0];
    if (!response.ok || payload?.error || item?.error) {
      return {
        ok: false,
        reviewRequired: true,
        rawText: '',
        entries: [],
        error:
          item?.error?.message ||
          payload?.error?.message ||
          `Google Vision mengembalikan HTTP ${response.status}.`,
      };
    }
    const rawText = String(item?.fullTextAnnotation?.text ?? '').trim();
    return {
      ok: true,
      reviewRequired: true,
      rawText,
      entries: parseRosterLinesFromText(rawText),
    };
  } catch (error) {
    return {
      ok: false,
      reviewRequired: true,
      rawText: '',
      entries: [],
      error: error instanceof Error ? error.message : 'Gagal menghubungi Google Cloud Vision.',
    };
  }
}
