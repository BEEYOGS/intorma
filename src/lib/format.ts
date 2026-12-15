export function rupiah(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value))) return '-';
  return 'Rp' + new Intl.NumberFormat('id-ID').format(Math.round(Number(value)));
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
}

export function tanggal(d: string | Date | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

export function jam(d: string | Date | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

export function tanggalJam(d: string | Date | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

/**
 * Normalkan nomor WhatsApp Indonesia menjadi SATU bentuk baku: `62` + 8..13 digit.
 *
 * CACAT YANG DIPERBAIKI (terbukti, bukan dugaan): versi lama hanya menangani awalan
 * `0` dan `8`, lalu memotong semua non-digit. Nomor yang ditulis `+62 899-9999-999`
 * punya digit pertama `6`, sehingga TIDAK cocok dengan cabang mana pun dan lolos
 * apa adanya sebagai `628999999999`.
 *
 * Akibatnya satu pelanggan yang sama bisa tersimpan dalam DUA bentuk:
 *   '089999999999'      -> '6289999999999'
 *   '+62 899-9999-999'  -> '628999999999'   <-- berbeda
 * Karena identitas pelanggan dicocokkan dengan perbandingan string penuh
 * (`customers.wa = $1`, `o.wa === wa`), bentuk yang berbeda = pelanggan dan
 * riwayat pesanannya tidak saling dikenali.
 *
 * Aturan sekarang: buang non-digit -> tangani awalan negara apa pun bentuknya
 * (`+62`, `62`, `0062`) -> `0` menjadi `62` -> `8` menjadi `628`.
 * Semua jalur menuju bentuk yang sama untuk digit yang sama.
 */
export function normalizeWA(input: unknown): string {
  if (typeof input !== 'string' && typeof input !== 'number') return '';
  // Awalan negara diproses SEBELUM membuang '+' agar `+62` tidak hilang.
  let n = String(input).trim().replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  // `0062...` (awalan internasional gaya lama) juga menuju bentuk yang sama.
  if (n.startsWith('0062')) n = n.slice(2);
  if (n.startsWith('0')) n = '62' + n.slice(1);
  else if (n.startsWith('8')) n = '62' + n;
  return /^62\d{8,13}$/.test(n) ? n : '';
}

export function formatWaDisplay(wa: string): string {
  const n = normalizeWA(wa) || wa.replace(/\D/g, '');
  if (n.length < 8) return wa;
  return `+${n.slice(0, 2)} ${n.slice(2, 5)}-${n.slice(5, 9)}-${n.slice(9)}`;
}

export function waHref(waNumber: string, text?: string): string {
  const normalized = normalizeWA(waNumber) || '6289617607952';
  const base = `https://wa.me/${normalized}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function isValidCode(code: string): boolean {
  return /^INT-[A-Z0-9]{4,16}$/.test(normalizeCode(code));
}

/** Ringkasan durasi ringkas untuk badge tenggat: "12 mnt", "4 j 12 m", "2 hr 4 j". */
function compactDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.floor(ms / 60_000));
  if (totalMinutes < 60) return `${totalMinutes} mnt`;
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) {
    const minutes = totalMinutes % 60;
    return minutes === 0 ? `${totalHours} j` : `${totalHours} j ${minutes} m`;
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours === 0 ? `${days} hr` : `${days} hr ${hours} j`;
}

export function deadlineBadgeInfo(
  deadlineAt: string | null | undefined,
  status: string,
  nowMs = Date.now(),
): { label: string; tone: 'overdue' | 'soon' | 'ok' } | null {
  if (!deadlineAt || status === 'selesai' || status === 'batal') return null;
  const target = new Date(deadlineAt);
  if (Number.isNaN(target.getTime())) return null;
  const diff = target.getTime() - nowMs;
  if (diff < 0 && diff > -60_000) {
    return { label: 'Baru saja lewat tenggat', tone: 'overdue' };
  }
  if (diff < 0) {
    return { label: `Terlambat ${compactDuration(Math.abs(diff))}`, tone: 'overdue' };
  }
  if (diff <= 6 * 3600_000) {
    return { label: `Sisa ${compactDuration(diff)}`, tone: 'soon' };
  }
  return { label: `Sisa ${compactDuration(diff)}`, tone: 'ok' };
}

/** Angka nominal untuk input: hanya digit, ditampilkan dengan titik ribuan (1.000.000). */
export function formatIdInput(value: string | number | null | undefined): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return new Intl.NumberFormat('id-ID').format(Number(digits));
}

/** Ambil digit saja dari input nominal (membuang titik/pemisah). */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}
