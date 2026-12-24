'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Wrench } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { convertFromCm } from '../../src/lib/unit-convert';

const PUBLIC_TOOLS = [
  { href: '/kalkulator', title: 'Kalkulator Cetak Meteran', desc: 'Hitung estimasi spanduk, banner, & stiker cepat.' },
  { href: '/estimasi-kilat', title: 'Estimasi Kilat & Stiker A3+', desc: 'Simulasi biaya ekspres same-day & isi stiker per lembar.' },
  { href: '/preflight', title: 'Cek Resolusi File (DPI)', desc: 'Pastikan gambar tajam dan tidak pecah sebelum cetak.' },
  { href: '/panduan-desain', title: 'Panduan Desain & Bleed', desc: 'Rasio anti-gepeng, tinggi font jarak baca, & area aman.' },
  { href: '/paket', title: 'Paket Bundling UMKM', desc: 'Paket hemat buka toko, kafe, & event Singkawang.' },
  { href: '/merch', title: 'Foto, Tote Bag & ID Card', desc: 'Estimasi harga merchandise, bingkai foto, & label roll.' },
  { href: '/nota-ncr', title: 'Nota NCR & Jersey Tim', desc: 'Hitung buku nota 1–4 ply & jersey full print sublimasi.' },
  { href: '/ukuran', title: 'Standar Ukuran & Ongkir', desc: 'Daftar ukuran kertas & estimasi ongkir Kalbar.' },
  { href: '/pajak', title: 'PPN/PPh 23 & vCard 3.0', desc: 'Rincian faktur pajak instansi & payload QR kartu nama.' },
  { href: '/loyalitas', title: 'Tier Member & Simulasi DP', desc: 'Cek poin loyalitas pelanggan & pembagian DP/pelunasan.' },
  { href: '/jam-buka', title: 'Jam Buka Studio (WIB)', desc: 'Status buka live & jadwal operasional Singkawang.' },
  { href: '/penawaran', title: 'Generator Penawaran PDF', desc: 'Buat surat penawaran harga cetak resmi siap unduh.' },
];

export default function AlatPage() {
  const [cmVal, setCmVal] = useState('21');
  const [dpiVal, setDpiVal] = useState('300');
  const conv = useMemo(() => convertFromCm(Number(cmVal) || 0, Number(dpiVal) || 300), [cmVal, dpiVal]);

  return (
    <NextShell>
      <section className="shell max-w-5xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Wrench className="size-3.5" aria-hidden="true" />
            Pusat alat bantu pelanggan
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Hub Alat Cetak in.torma</h1>
          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            Semua kalkulator, panduan ukuran, cek DPI, dan simulasi harga tersedia gratis dalam satu halaman.
          </p>
        </div>

        {/* Konverter Satuan Live */}
        <section className="card space-y-4 p-6">
          <h2 className="text-base font-semibold">Konverter Satuan Cetak Cepat</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-[var(--text-muted)]">
              Nilai dalam cm
              <input type="number" min={0} step="0.1" value={cmVal} onChange={(e) => setCmVal(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              Resolusi (DPI)
              <input type="number" min={1} value={dpiVal} onChange={(e) => setDpiVal(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-center font-mono sm:grid-cols-4">
            <div><p className="text-[10px] text-[var(--text-muted)]">Milimeter</p><p className="mt-1 text-lg font-semibold tabular-nums">{conv.mm} mm</p></div>
            <div><p className="text-[10px] text-[var(--text-muted)]">Meter</p><p className="mt-1 text-lg font-semibold tabular-nums">{conv.m} m</p></div>
            <div><p className="text-[10px] text-[var(--text-muted)]">Inci</p><p className="mt-1 text-lg font-semibold tabular-nums">{conv.inch}&quot;</p></div>
            <div><p className="text-[10px] text-[var(--text-muted)]">Pixel (@{dpiVal || 300} DPI)</p><p className="mt-1 text-lg font-semibold text-[var(--accent)] tabular-nums">{conv.px.toLocaleString('id-ID')} px</p></div>
          </div>
        </section>

        {/* Grid Tautan */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PUBLIC_TOOLS.map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              className="card flex flex-col justify-between gap-2 p-5 transition-colors hover:border-[var(--accent)]"
            >
              <h3 className="text-sm font-semibold">{tool.title}</h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{tool.desc}</p>
            </Link>
          ))}
        </div>
      </section>
    </NextShell>
  );
}
