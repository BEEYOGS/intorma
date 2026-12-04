/** Aturan pesan pada ruang kerja pesanan. Dipakai server dan UI agar validasi konsisten. */
export const MESSAGE_BODY_MIN = 2;
export const MESSAGE_BODY_MAX = 2000;

export type MessageViewer = 'customer' | 'studio';

/** Bersihkan input: normalisasi baris baru, buang karakter kontrol, rapikan spasi berlebih. */
export function normalizeMessageBody(value: unknown): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function messageBodyError(value: unknown): string | null {
  const body = normalizeMessageBody(value);
  if (body.length < MESSAGE_BODY_MIN) return 'Tulis pesan minimal 2 karakter.';
  if (body.length > MESSAGE_BODY_MAX) return `Pesan maksimal ${MESSAGE_BODY_MAX.toLocaleString('id-ID')} karakter.`;
  return null;
}

/** Potongan pesan satu baris untuk notifikasi WhatsApp dan ringkasan. */
export function messageSnippet(value: unknown, maxLength = 90): string {
  const flat = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  return flat.length > maxLength ? `${flat.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…` : flat;
}

export function messageTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

const CUSTOMER_QUICK_REPLIES = [
  'Kapan estimasi selesainya?',
  'Bisa kirim update progres desainnya?',
  'Saya ingin menambahkan catatan revisi.',
  'Saya sudah transfer, mohon dicek ya.',
];

const STUDIO_QUICK_REPLIES = [
  'Terima kasih, kami cek dulu ya.',
  'File final sudah kami siapkan. Mohon dicek.',
  'Boleh kirim link file atau referensi tambahannya?',
  'Mohon konfirmasi alamat pengiriman pesanan ini.',
];

export function quickRepliesFor(viewer: MessageViewer): string[] {
  return viewer === 'studio' ? STUDIO_QUICK_REPLIES : CUSTOMER_QUICK_REPLIES;
}
