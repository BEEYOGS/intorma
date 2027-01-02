import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Sparkles } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { getUpsellSuggestions, type MainProductKey } from '../../lib/bundle-upsell';
import { buildWaShareUrl } from '../../lib/whatsapp-share';
import { STUDIO_DEFAULT_WA } from '../../lib/gowa-config';
import { rupiah } from '../../lib/format';

const CATEGORIES: Array<{ key: MainProductKey; label: string }> = [
  { key: 'spanduk', label: 'Spanduk / Banner' },
  { key: 'stiker', label: 'Stiker Kemasan' },
  { key: 'kartu_nama', label: 'Kartu Nama' },
  { key: 'jersey', label: 'Jersey Tim' },
  { key: 'undangan', label: 'Undangan / Acara' },
];

export function RekomendasiPage() {
  const [selected, setSelected] = useState<MainProductKey>('spanduk');
  const suggestions = useMemo(() => getUpsellSuggestions(selected), [selected]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Rekomendasi pelengkap pintar
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)] sm:text-4xl">Pasangan Cetak Terbaik Untuk Proyek Anda</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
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
                className={`min-h-11 cursor-pointer rounded-[4px] border px-4 text-sm font-medium transition-colors ${active ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'}`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {suggestions.map((item) => {
            const waUrl = buildWaShareUrl(STUDIO_DEFAULT_WA, `Halo in.torma! Saya mau pesan ${selected} sekalian tanya ${item.title}.`);
            return (
              <article key={item.title} className="oc-card flex flex-col justify-between gap-4 p-6">
                <div className="space-y-2">
                  <h2 className="text-lg font-semibold text-[var(--v2-text-base)]">{item.title}</h2>
                  <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                    Mulai {rupiah(item.startingPrice)}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{item.reason}</p>
                </div>
                <a href={waUrl} target="_blank" rel="noreferrer" className="oc-btn-contrast inline-flex min-h-11 items-center justify-center rounded-[4px] px-4 text-sm font-semibold">
                  Tambahkan via WhatsApp
                </a>
              </article>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink href="/bandingkan-paket" className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium">
            Bandingkan 3 Pilihan Cetak
          </AppLink>
          <AppLink href="/order" className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium">
            Buka Formulir Order
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
