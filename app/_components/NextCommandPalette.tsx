'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from '../../src/components/ui/d2-icons';

export interface NextCommandItem {
  label: string;
  href: string;
  group: string;
  keywords?: string;
}

const DEFAULT_COMMANDS: NextCommandItem[] = [
  { label: 'Ruang Pemilik', href: '/admin/owner', group: 'Eksekutif', keywords: 'owner dashboard omzet' },
  { label: 'High Engine System', href: '/admin/engine', group: 'Eksekutif', keywords: 'scheduler bottleneck churn reorder rop guard imposisi kpi' },
  { label: 'Autopilot Engine v2', href: '/admin/autopilot', group: 'Eksekutif', keywords: 'sla rfm margin elasticity batching digest wa' },
  { label: 'Wave 200 Command Hub', href: '/admin/milestone-200', group: 'Eksekutif', keywords: 'event bus negosiasi b2b lead scoring printhead runway shift' },
  { label: 'Pesanan', href: '/admin', group: 'Operasional', keywords: 'order antrean' },
  { label: 'Pembayaran & DP', href: '/admin/pembayaran', group: 'Operasional', keywords: 'lunas piutang bayar' },
  { label: 'Tutup Kasir, QC & Roll', href: '/admin/kasir', group: 'Operasional', keywords: 'kasir laci qc checklist roll promo' },
  { label: 'CRM Pelanggan', href: '/admin/pelanggan', group: 'Operasional', keywords: 'customer vip repeat' },
  { label: 'Pesan Pelanggan', href: '/admin/pesan', group: 'Operasional', keywords: 'chat inbox wa' },
  { label: 'WA GoWA Live Inbox', href: '/admin/wa-inbox', group: 'Operasional', keywords: 'whatsapp gowa chat masuk 089617607952' },
  { label: 'Broadcast WhatsApp Aman', href: '/admin/wa-broadcast', group: 'Operasional', keywords: 'blast kirim massal wa gowa' },
  { label: 'Parser Order WhatsApp', href: '/admin/wa-parser', group: 'Operasional', keywords: 'ekstrak order wa sla countdown' },
  { label: 'Studio & SPK', href: '/admin/studio', group: 'Produksi', keywords: 'desain pdf folder' },
  { label: 'Studio Desainer (Browser in App)', href: '/admin/studio-desainer', group: 'Produksi', keywords: 'photopea excalidraw drawio penpot png aset warna palette' },
  { label: 'Tim Lapangan', href: '/admin/lapangan', group: 'Produksi', keywords: 'pasang antar signage' },
  { label: 'Batch Jersey & Roster', href: '/admin/batch', group: 'Produksi', keywords: 'jersey csv nama nomor' },
  { label: 'Konversi Data', href: '/admin/konversi', group: 'Alat', keywords: 'csv tsv json excel' },
  { label: 'QR & Barcode', href: '/admin/qr', group: 'Alat', keywords: 'qr code png' },
  { label: 'Kalkulator Teknis Cetak', href: '/admin/kalkulator-teknis', group: 'Alat', keywords: 'dpi ppi bleed gsm berat' },
  { label: 'Alat Bantu Desainer Studio', href: '/admin/desain', group: 'Alat', keywords: 'cmyk hex bleed rasio jarak baca margin invoice' },
  { label: 'Radar Deadline & SLA', href: '/admin/deadline', group: 'Produksi', keywords: 'telat sla jatuh tempo' },
  { label: 'Template WhatsApp', href: '/admin/template-wa', group: 'Alat', keywords: 'wa pesan broadcast' },
  { label: 'Kalkulator HPP & Margin', href: '/admin/hpp', group: 'Laporan', keywords: 'hpp laba untung harga jual' },
  { label: 'Kalkulator Grosir & Finishing', href: '/admin/grosir', group: 'Alat', keywords: 'grosir diskon mata ayam lanyard tinta' },
  { label: 'Kalkulator Offset & Merch', href: '/admin/kertas', group: 'Alat', keywords: 'stiker a3+ booklet akrilik mug cutting stempel' },
  { label: 'Sablon, DTF, UV & Banner', href: '/admin/sablon-uv', group: 'Alat', keywords: 'sablon dtf uv flatbed rollup amplop' },
  { label: 'Kalender, Paper Bag & Pajak', href: '/admin/katalog-cetak', group: 'Alat', keywords: 'kalender paper bag kartu nama brosur ppn pph' },
  { label: 'Neon Flex, Wrap & Lembur', href: '/admin/signage-pro', group: 'Alat', keywords: 'neon flex car wrap plakat jersey ncr lembur' },
  { label: 'Imposisi & Roll Banner', href: '/admin/imposisi', group: 'Alat', keywords: 'a3+ stiker roll cmyk waste' },
  { label: 'Plotter, ICC & Tag SPK', href: '/admin/plotter', group: 'Alat', keywords: 'hem spanduk contour cutting icc fogra39 tag spk' },
  { label: 'Generator Penawaran PDF', href: '/penawaran', group: 'Publik', keywords: 'quotation surat penawaran' },
  { label: 'Checklist Shift Harian', href: '/admin/shift', group: 'Produksi', keywords: 'buka tutup shift nozzle' },
  { label: 'Standar Ukuran & Ongkir', href: '/ukuran', group: 'Publik', keywords: 'a3 a4 ongkir singkawang kalbar' },
  { label: 'Jam Buka & Lokasi Studio', href: '/jam-buka', group: 'Publik', keywords: 'jadwal operasional wib singkawang' },
  { label: 'Estimasi Kilat & Stiker A3+', href: '/estimasi-kilat', group: 'Publik', keywords: 'sameday ekspres urgent stiker' },
  { label: 'Tier Member & Poin Loyalitas', href: '/loyalitas', group: 'Publik', keywords: 'poin member diskon dp' },
  { label: 'Simulasi PPN/PPh 23 & vCard', href: '/pajak', group: 'Publik', keywords: 'faktur pajak instansi vcard qr' },
  { label: 'Cek Kelayakan File (DPI)', href: '/preflight', group: 'Publik', keywords: 'preflight dpi resolusi pecah buram' },
  { label: 'Inventaris Bahan', href: '/admin/inventaris', group: 'Gudang', keywords: 'stok flexi tinta' },
  { label: 'Vendor & PO', href: '/admin/vendor', group: 'Gudang', keywords: 'supplier restock' },
  { label: 'Layanan & Harga', href: '/admin/layanan', group: 'Katalog', keywords: 'service produk' },
  { label: 'Promo & Diskon', href: '/admin/promo', group: 'Katalog', keywords: 'kupon voucher' },
  { label: 'Moderasi Ulasan', href: '/admin/ulasan', group: 'Katalog', keywords: 'review rating' },
  { label: 'Analitik & Margin', href: '/admin/analitik', group: 'Laporan', keywords: 'grafik laba' },
  { label: 'Target BEP & Kontras Warna', href: '/admin/target', group: 'Laporan', keywords: 'bep omzet antrean wcag warna' },
  { label: 'Biaya Mesin & Skor Prioritas', href: '/admin/mesin', group: 'Laporan', keywords: 'penyusutan listrik ltv prioritas spine wa quote' },
  { label: 'Rasio Keuangan & Stok Habis', href: '/admin/keuangan', group: 'Laporan', keywords: 'keuangan laba bersih stok hari pembulatan harga serat' },
  { label: 'Paket Bundling UMKM', href: '/paket', group: 'Publik', keywords: 'promo paket hemat umkm bahan' },
  { label: 'Panduan Desain Siap Cetak', href: '/panduan-desain', group: 'Publik', keywords: 'bleed rasio font jarak baca spanduk' },
  { label: 'Kalkulator Merch & Foto', href: '/merch', group: 'Publik', keywords: 'foto bingkai tote bag pin ganci id card label roll' },
  { label: 'Kalkulator Nota NCR & Jersey', href: '/nota-ncr', group: 'Publik', keywords: 'nota kwitansi surat jalan ncr jersey tim' },
  { label: 'Hub Alat Cetak Lengkap', href: '/alat', group: 'Publik', keywords: 'tools kalkulator konverter satuan cm mm px' },
  { label: 'Jadwal Ambil & Kurir', href: '/jadwal-ambil', group: 'Publik', keywords: 'slot ambil antar kurir singkawang wib' },
  { label: 'Program Referral & FAQ', href: '/referral', group: 'Publik', keywords: 'bonus teman diskon faq' },
  { label: 'Promo Musiman Singkawang', href: '/promo-musiman', group: 'Publik', keywords: 'cap go meh ramadan hut ri cashback' },
  { label: 'Smart Quote Penawaran Cepat', href: '/penawaran-cepat', group: 'Publik', keywords: 'estimasi cepat smart quote grosir dp ppn' },
  { label: 'Bandingkan 3 Pilihan Cetak', href: '/bandingkan-paket', group: 'Publik', keywords: 'ekonomis standar premium bandingkan' },
  { label: 'Rekomendasi Paket Pelengkap', href: '/rekomendasi', group: 'Publik', keywords: 'upsell cross sell rekomendasi pasangan cetak' },
  { label: 'Kalender Event', href: '/admin/kalender', group: 'Laporan', keywords: 'jadwal musiman' },
  { label: 'Sistem & Audit', href: '/admin/sistem', group: 'Sistem', keywords: 'gateway backup log' },
  { label: 'Pengaturan Studio', href: '/admin/pengaturan', group: 'Sistem', keywords: 'rekening user role' },
  { label: 'Lihat Toko Publik', href: '/', group: 'Publik', keywords: 'beranda home' },
  { label: 'Formulir Order', href: '/order', group: 'Publik', keywords: 'checkout' },
  { label: 'Kalkulator Cetak', href: '/kalkulator', group: 'Publik', keywords: 'hitung meteran' },
];

export function NextCommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEFAULT_COMMANDS;
    return DEFAULT_COMMANDS.filter((item) =>
      `${item.label} ${item.group} ${item.keywords ?? ''}`.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  if (!open) return null;

  const go = (item: NextCommandItem | undefined) => {
    if (!item) return;
    onClose();
    router.push(item.href);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center px-3 pt-[10vh]">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Navigasi cepat admin"
        className="relative w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 transition-colors focus-within:border-[var(--accent)]">
          <Search className="size-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                go(results[active]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Cari halaman, alat, atau aksi…"
            className="h-12 w-full border-0 bg-transparent text-sm text-[var(--text-primary)] outline-none focus-visible:outline-none! focus-visible:shadow-none! focus-visible:border-transparent! placeholder:text-[var(--text-muted)]"
          />
          <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            esc
          </kbd>
        </div>

        <ul className="max-h-[52vh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <li className="py-8 text-center text-xs text-[var(--text-muted)]">
              Tidak ada hasil untuk &ldquo;{query}&rdquo;.
            </li>
          ) : (
            results.map((item, idx) => (
              <li key={item.href}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(idx)}
                  onClick={() => go(item)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    idx === active
                      ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                    {item.group}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
