import { encodeBreakdown, getDefaultSelection } from './pricing';
import type { Order, QuoteSelection, Service, ServiceOptionGroup } from './types';

/** Ambil jumlah pcs dari label snapshot opsi. Contoh: 'S (3 pcs)' atau '12 pcs'. */
function parsePieceCount(label: string): number | null {
  const match = label.match(/\((\d+)\s*pcs\)|^(\d+)\s*pcs$/i);
  const raw = match?.[1] ?? match?.[2];
  if (!raw) return null;
  const count = Number(raw);
  return Number.isFinite(count) && count >= 0 ? count : null;
}

function hasActiveOption(group: ServiceOptionGroup, code: string): boolean {
  return group.options.some((option) => option.code === code && option.active !== false);
}

/**
 * Menyusun ulang pilihan opsi dari snapshot pesanan lama agar 'Pesan lagi' tidak
 * kehilangan bahan, finishing, atau rincian ukuran yang sudah dipilih pelanggan.
 * Snapshot hanya menyimpan agregat, jadi jumlah pcs dibaca dari label yang dibuat
 * pricing.ts (mis. 'S (3 pcs)'). Jika snapshot tidak ada, dipakai pilihan default.
 */
export function buildReorderSelection(service: Service, order: Order): QuoteSelection {
  const defaults = getDefaultSelection(service);
  const selection: QuoteSelection = {};
  for (const [key, values] of Object.entries(defaults)) {
    selection[key] = [...values];
  }

  const snapshotOptions = order.snapshot?.options ?? [];
  for (const group of service.option_groups ?? []) {
    const entries = snapshotOptions.filter((entry) => entry.group === group.code);
    if (entries.length === 0) continue;

    if (group.select_type === 'breakdown') {
      const counts: Record<string, number> = {};
      for (const entry of entries) {
        if (!hasActiveOption(group, entry.code)) continue;
        const count = parsePieceCount(entry.label);
        if (count !== null && count > 0) counts[entry.code] = count;
      }
      if (Object.keys(counts).length > 0) selection[group.code] = encodeBreakdown(counts);
      continue;
    }

    if (group.select_type === 'count') {
      const entry = entries.find((candidate) => hasActiveOption(group, candidate.code));
      const count = entry ? parsePieceCount(entry.label) : null;
      if (count !== null) selection[group.code] = [String(count)];
      continue;
    }

    const codes = Array.from(new Set(entries.map((entry) => entry.code))).filter((code) =>
      hasActiveOption(group, code),
    );
    if (codes.length > 0) selection[group.code] = codes;
  }

  return selection;
}

/** Tautan pemesanan ulang lengkap dengan jumlah, ukuran, dan opsi dari pesanan lama. */
export function buildReorderHref(service: Service, order: Order): string {
  const params = new URLSearchParams();
  params.set('layanan', service.id);

  const qty = Number(order.qty);
  if (Number.isFinite(qty) && qty > 0) params.set('qty', String(qty));
  if (service.pricing_model === 'area') {
    if (order.width_cm != null) params.set('w', String(order.width_cm));
    if (order.height_cm != null) params.set('h', String(order.height_cm));
  }

  params.set('sel', JSON.stringify(buildReorderSelection(service, order)));
  return `/order?${params.toString()}`;
}
