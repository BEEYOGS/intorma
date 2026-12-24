/**
 * Penomoran faktur resmi & konversi angka ke kalimat terbilang Bahasa Indonesia.
 */
export function formatInvoiceNumber(seq: number, date = new Date(), prefix = 'INV/INT'): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const num = String(Math.max(1, Math.floor(seq || 1))).padStart(4, '0');
  return `${prefix}/${yyyy}${mm}/${num}`;
}

const SATUAN = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
];

function terbilangInt(n: number): string {
  const x = Math.floor(Math.abs(n));
  if (x < 12) return SATUAN[x];
  if (x < 20) return `${terbilangInt(x - 10)} belas`;
  if (x < 100) return `${terbilangInt(Math.floor(x / 10))} puluh ${terbilangInt(x % 10)}`.trim();
  if (x < 200) return `seratus ${terbilangInt(x - 100)}`.trim();
  if (x < 1000) return `${terbilangInt(Math.floor(x / 100))} ratus ${terbilangInt(x % 100)}`.trim();
  if (x < 2000) return `seribu ${terbilangInt(x - 1000)}`.trim();
  if (x < 1_000_000) return `${terbilangInt(Math.floor(x / 1000))} ribu ${terbilangInt(x % 1000)}`.trim();
  if (x < 1_000_000_000) return `${terbilangInt(Math.floor(x / 1_000_000))} juta ${terbilangInt(x % 1_000_000)}`.trim();
  return `${terbilangInt(Math.floor(x / 1_000_000_000))} miliar ${terbilangInt(x % 1_000_000_000)}`.trim();
}

export function terbilangRupiah(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  if (rounded === 0) return 'Nol rupiah';
  const words = terbilangInt(rounded).replace(/\s+/g, ' ').trim();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} rupiah`;
}
