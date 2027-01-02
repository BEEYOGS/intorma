import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Wrench } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { convertFromCm } from '../../lib/unit-convert';

const PUBLIC_TOOLS = [
  { href: '/kalkulator', title: 'Kalkulator Cetak Meteran', desc: 'Hitung estimasi spanduk, banner, & stiker cepat.' },
  { href: '/estimasi-kilat', title: 'Estimasi Kilat & Stiker A3+', desc: 'Simulasi biaya ekspres same-day & isi stiker per lembar.' },
  { href: '/preflight', title: 'Cek Resolusi File (DPI)', desc: 'Pastikan gambar tajam dan tidak pecah sebelum cetak.' },
  { href: '/panduan-desain', title: 'Panduan Desain & Bleed', desc: 'Rasio anti-gepeng, tinggi font jarak baca, & area aman.' },
  { href: '/paket', title: 'Paket Bundling UMKM', desc: 'Paket hemat buka toko, kafe, & event Singkawang.' },
  { href: '/bandingkan-paket', title: 'Bandingkan 3 Pilihan Cetak', desc: 'Bandingkan opsi Ekonomis, Standar, & Premium secara transparan.' },
  { href: '/merch', title: 'Foto, Tote Bag & ID Card', desc: 'Estimasi harga merchandise, bingkai foto, & label roll.' },
  { href: '/nota-ncr', title: 'Nota NCR & Jersey Tim', desc: 'Hitung buku nota 1–4 ply & jersey full print sublimasi.' },
  { href: '/ukuran', title: 'Standar Ukuran & Ongkir', desc: 'Daftar ukuran kertas & estimasi ongkir Kalbar.' },
  { href: '/pajak', title: 'PPN/PPh 23 & vCard 3.0', desc: 'Rincian faktur pajak instansi & payload QR kartu nama.' },
  { href: '/loyalitas', title: 'Tier Member & Simulasi DP', desc: 'Cek poin loyalitas pelanggan & pembagian DP/pelunasan.' },
  { href: '/jam-buka', title: 'Jam Buka Studio (WIB)', desc: 'Status buka live & jadwal operasional Singkawang.' },
  { href: '/penawaran', title: 'Generator Penawaran PDF', desc: 'Buat surat penawaran harga cetak resmi siap unduh.' },
  { href: '/penawaran-cepat', title: 'Penawaran Instan Transparan', desc: 'Smart Quote dengan diskon grosir, finishing, PPN, & DP.' },
  { href: '/promo-musiman', title: 'Promo Musiman & Cashback', desc: 'Simulasi cashback Cap Go Meh, Ramadan, & akhir tahun.' },
  { href: '/rekomendasi', title: 'Rekomendasi Paket Pelengkap', desc: 'Saran produk pendamping terbaik untuk proyek cetak Anda.' },
  { href: '/jadwal-ambil', title: 'Jadwal Ambil & Antar', desc: 'Cek slot pengambilan studio & kurir lokal Singkawang.' },
  { href: '/referral', title: 'Bonus Referral & FAQ Cepat', desc: 'Simulasi bonus ajak teman 5% & pencarian FAQ cepat.' },
];

export function AlatPage() {
  const [cmVal, setCmVal] = useState('21');
  const [dpiVal, setDpiVal] = useState('300');
  const conv = useMemo(() => convertFromCm(Number(cmVal) || 0, Number(dpiVal) || 300), [cmVal, dpiVal]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Wrench className="size-3.5" aria-hidden="true" />
            Pusat alat bantu pelanggan
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)] sm:text-4xl">Hub Alat Cetak in.torma</h1>
          <p className="max-w-2xl text-sm text-[var(--v2-text-muted)]">
            Semua kalkulator, panduan ukuran, cek DPI, dan simulasi harga tersedia gratis dalam satu halaman.
          </p>
        </div>

        {/* Konverter Satuan Live */}
        <section className="oc-card space-y-4 p-6">
          <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Konverter Satuan Cetak Cepat</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-[var(--v2-text-faint)]">
              Nilai dalam cm
              <input type="number" min={0} step="0.1" value={cmVal} onChange={(e) => setCmVal(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
            </label>
            <label className="text-xs text-[var(--v2-text-faint)]">
              Resolusi (DPI)
              <input type="number" min={1} value={dpiVal} onChange={(e) => setDpiVal(e.target.value)} className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 text-center font-mono sm:grid-cols-4">
            <div><p className="text-[10px] text-[var(--v2-text-faint)]">Milimeter</p><p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">{conv.mm} mm</p></div>
            <div><p className="text-[10px] text-[var(--v2-text-faint)]">Meter</p><p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">{conv.m} m</p></div>
            <div><p className="text-[10px] text-[var(--v2-text-faint)]">Inci</p><p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-base)]">{conv.inch}&quot;</p></div>
            <div><p className="text-[10px] text-[var(--v2-text-faint)]">Pixel (@{dpiVal || 300} DPI)</p><p className="mt-1 text-lg font-semibold tabular-nums text-[var(--v2-text-accent)]">{conv.px.toLocaleString('id-ID')} px</p></div>
          </div>
        </section>

        {/* Grid Tautan */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PUBLIC_TOOLS.map((tool) => (
            <AppLink
              key={tool.href}
              href={tool.href}
              className="oc-card flex flex-col justify-between gap-2 p-5 transition-colors hover:border-[var(--v2-border-strong)]"
            >
              <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">{tool.title}</h3>
              <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{tool.desc}</p>
            </AppLink>
          ))}
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
