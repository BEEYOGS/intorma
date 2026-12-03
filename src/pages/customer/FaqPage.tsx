import React, { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Search } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { FAQS } from '../../lib/catalog-data';
import { waHref } from '../../lib/format';
import { Input } from '../../components/ui/Input';
import { GeistSection } from '../../components/ui/GeistGrid';

export function FaqPage() {
  const { bootstrap } = useApp();
  const { settings } = bootstrap;
  const [query, setQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header />

      <main id="konten" className="flex-1">
        <GeistSection>
          <div className="px-6 py-10 sm:px-10 sm:py-12">
            <p className="font-mono text-xs text-[var(--text-muted)]">Informasi &amp; Bantuan</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
              Pertanyaan yang sering ditanyakan.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Panduan lengkap mengenai kalkulasi harga, format file siap cetak, pembayaran transfer
              bank, dan pelacakan progres produksi.
            </p>

            <div className="relative mt-6 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari pertanyaan..."
                className="pl-10"
              />
            </div>
          </div>
        </GeistSection>

        <GeistSection subtle>
          <div className="p-6 sm:p-10 space-y-8">
            <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg)]">
              {filteredFaqs.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer transition-colors"
                    >
                      <span>{item.q}</span>
                      <span className="font-mono text-[var(--text-muted)] shrink-0">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 sm:grid-cols-2 sm:items-center">
              <div>
                <h2 className="font-display text-base font-semibold">Butuh konsultasi langsung?</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Hubungi studio melalui WhatsApp {settings.waDisplay} atau langsung buat pesanan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <a
                  href={waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="comfort-target inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <span>WhatsApp</span>
                  <ExternalLink className="size-3.5" />
                </a>
                <AppLink
                  href="/order"
                  className="comfort-target inline-flex items-center gap-2 rounded-md bg-neutral-950 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
                >
                  <span>Mulai Pesan</span>
                  <ArrowRight className="size-3.5" />
                </AppLink>
              </div>
            </div>
          </div>
        </GeistSection>
      </main>

      <Footer />
    </div>
  );
}
