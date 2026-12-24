/**
 * Parser teks pesanan dari chat WhatsApp pelanggan menjadi field terstruktur.
 */
import { normalizeWA } from './format';

export interface ParsedWaOrder {
  name: string;
  wa: string;
  service: string;
  size: string;
  qty: number;
  note: string;
}

function grab(text: string, labels: string[]): string {
  for (const label of labels) {
    const re = new RegExp(`^\\s*${label}\\s*[:=-]\\s*(.+)$`, 'im');
    const m = re.exec(text);
    if (m?.[1]) return m[1].trim();
  }
  return '';
}

export function parseWaOrderText(raw: string): ParsedWaOrder {
  const text = String(raw ?? '');
  const qtyRaw = grab(text, ['qty', 'jumlah', 'banyak', 'pcs']);
  const qtyNum = Number(qtyRaw.replace(/[^\d]/g, ''));
  return {
    name: grab(text, ['nama', 'pemesan', 'atas nama', 'an']),
    wa: normalizeWA(grab(text, ['wa', 'whatsapp', 'hp', 'telp', 'nomor', 'no'])),
    service: grab(text, ['layanan', 'produk', 'cetak', 'order', 'pesanan']),
    size: grab(text, ['ukuran', 'dimensi', 'size']),
    qty: Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 1,
    note: grab(text, ['catatan', 'note', 'keterangan', 'finishing']),
  };
}
