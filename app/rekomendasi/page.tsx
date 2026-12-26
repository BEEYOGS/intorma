'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { getUpsellSuggestions, type MainProductKey } from '../../src/lib/bundle-upsell';
import { buildWaShareUrl } from '../../src/lib/whatsapp-share';
import { rupiah } from '../../src/lib/format';

const CATEGORIES: Array<{ key: MainProductKey; label: string }> = [
  { key: 'spanduk', label: 'Spanduk / Banner' },
  { key: 'stiker', label: 'Stiker Kemasan' },
  { key: 'kartu_nama', label: 'Kartu Nama' },
  { key: 'jersey', label: 'Jersey Tim' },
  { key: 'undangan', label: 'Undangan / Acara' },
];

export default function RekomendasiPage() {
  const [selected, setSelected] = useState<MainProductKey>('spanduk');
  const suggestions = useMemo(() => getUpsellSuggestions(selected), [selected]);

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Rekomendasi pelengkap pintar
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Pasangan Cetak Terbaik Untuk Proyek Anda</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pilih kebutuhan utama Anda untuk melihat rekomendasi produk pelengkap yang paling sering dipesan bersamaan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const active = c.key === selected;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setSelected(c.key)}
                className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors ${active ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {suggestions.map((item) => {
            const waUrl = buildWaShareUrl('6289617607952', `Halo in.torma! Saya mau pesan ${selected} sekalian tanya ${item.title}.`);
            return (
              <article key={item.title} className="card flex flex-col justify-between gap-4 p-6">
                <div className="space-y-2">
                  <h2 className="text-lg font-semibold">{item.title}</h2>
                  <p className="font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
                    Mulai {rupiah(item.startingPrice)}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{item.reason}</p>
                </div>
                <a href={waUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]">
                  Tambahkan via WhatsApp
                </a>
              </article>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/bandingkan-paket" className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]">
            Bandingkan 3 Pilihan Cetak
          </Link>
          <Link href="/order" className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]">
            Buka Formulir Order
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
