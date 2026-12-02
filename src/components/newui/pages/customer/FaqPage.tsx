import React, { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Search } from 'lucide-react';
import { Header } from '../../layout/Header';
import { Footer } from '../../layout/Footer';
import { AppLink, useApp } from '../../../../lib/newui/router';
import { FAQS } from '../../../../lib/newui/catalog-data';
import { waHref } from '../../../../lib/newui/format';
import { Input } from '../../ui/Input';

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
    <div className="min-h-dvh flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-zinc-950 dark:text-zinc-50">
      <Header />

      <main id="konten" className="flex-1 mx-auto w-full max-w-[920px] px-4 py-12 sm:px-6 sm:py-16 space-y-10">
        <div>
          <p className="font-mono text-xs text-zinc-500">Informasi &amp; Bantuan</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Pertanyaan yang sering ditanyakan.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
            Panduan lengkap mengenai kalkulasi harga, format file siap cetak, pembayaran transfer
            bank, dan pelacakan progres produksi.
          </p>

          <div className="relative mt-6 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-zinc-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari pertanyaan..."
              className="pl-10"
            />
          </div>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          {filteredFaqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 cursor-pointer"
                >
                  <span>{item.q}</span>
                  <span className="font-mono text-zinc-400">{isOpen ? 'âˆ’' : '+'}</span>
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 sm:grid-cols-2 sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold">Butuh konsultasi langsung?</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Hubungi studio melalui WhatsApp {settings.waDisplay} atau langsung buat pesanan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <a
              href={waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi.')}
              target="_blank"
              rel="noopener noreferrer"
              className="comfort-target inline-flex items-center gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-2 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              <span>WhatsApp</span>
              <ExternalLink className="size-3.5" />
            </a>
            <AppLink
              href="/order"
              className="comfort-target inline-flex items-center gap-2 rounded-md bg-zinc-950 dark:bg-zinc-50 px-4 py-2 text-xs font-medium text-white dark:text-zinc-950"
            >
              <span>Mulai Pesan</span>
              <ArrowRight className="size-3.5" />
            </AppLink>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

