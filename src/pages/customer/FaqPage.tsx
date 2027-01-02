import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Search } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { AppLink, useApp } from '../../lib/router';
import { FAQS } from '../../lib/catalog-data';
import { waHref } from '../../lib/format';
import { FAQ_QUICK_KEYWORDS, filterFaqsByKeyword } from '../../lib/faq-quick-picks';

export function FaqPage() {
  const { bootstrap } = useApp();
  const { settings } = bootstrap;
  const [query, setQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filteredFaqs = useMemo(() => filterFaqsByKeyword(FAQS, query), [query]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />

      <main id="konten" className="flex-1">
        <section className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <div className="shell py-6 md:py-7">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--v2-text-faint)]">
                  <AppLink href="/" className="hover:text-[var(--v2-text-base)]">
                    Beranda
                  </AppLink>
                  <span aria-hidden="true">/</span>
                  <span className="text-[var(--v2-text-muted)]">FAQ</span>
                </nav>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-[var(--v2-text-base)] sm:text-[1.75rem]">
                  Pertanyaan umum
                </h1>
                <p className="mt-1 max-w-xl text-[13px] leading-5 text-[var(--v2-text-muted)]">
                  Panduan harga, file siap cetak, pembayaran transfer, sampai pelacakan produksi.
                </p>
              </div>
              <div className="lg:col-span-5">
                <label htmlFor="faq-search" className="sr-only">
                  Cari pertanyaan
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]"
                  />
                  <input
                    id="faq-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari pertanyaan, mis. revisi atau transfer..."
                    className="oc-input h-10 pl-9 pr-4"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Kata kunci populer FAQ">
                  {FAQ_QUICK_KEYWORDS.map((kw) => {
                    const active = query.trim().toLowerCase() === kw;
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => setQuery(active ? '' : kw)}
                        aria-pressed={active}
                        className={`oc-tag h-6 cursor-pointer px-2 font-sans text-[11px] ${
                          kw === 'dp' ? 'uppercase' : 'capitalize'
                        } ${
                          active
                            ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-03)] text-[var(--v2-text-base)]'
                            : 'hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]'
                        }`}
                      >
                        {kw === 'dp' ? 'DP' : kw}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                  {String(filteredFaqs.length).padStart(2, '0')} dari {FAQS.length} pertanyaan
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[var(--v2-bg-base)]">
          <div className="shell py-6 md:py-10">
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="order-2 lg:order-1 lg:col-span-4">
                <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-5 md:sticky md:top-[calc(var(--header-h)+1rem)]">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">Masih bingung?</p>
                  <h2 className="mt-2.5 text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">
                    Tanya langsung ke studio.
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-5 text-[var(--v2-text-muted)]">
                    Ceritakan kebutuhanmu, kami bantu pilih layanan dan estimasi yang paling masuk
                    akal.
                  </p>
                  <div className="mt-4 space-y-2">
                    <a
                      href={waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi.')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="oc-btn oc-btn-primary h-10 w-full px-3.5 text-xs font-semibold"
                    >
                      <span>WhatsApp {settings.waDisplay}</span>
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </a>
                    <AppLink href="/order" className="oc-btn oc-btn-neutral h-10 w-full px-3.5 text-xs">
                      <span>Mulai pesan</span>
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </AppLink>
                  </div>
                  <p className="mt-4 border-t-[0.5px] border-[var(--v2-border-muted)] pt-3.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                    Senin–Sabtu · 09.00–20.00 WIB
                  </p>
                </div>
              </div>

              <div className="order-1 lg:order-2 lg:col-span-8">
                {filteredFaqs.length === 0 ? (
                  <div className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-8 text-center">
                    <p className="text-base font-semibold tracking-[-0.02em] text-[var(--v2-text-base)]">Tidak ada yang cocok.</p>
                    <p className="mt-1.5 text-[13px] text-[var(--v2-text-muted)]">
                      Coba kata kunci lain, atau tanyakan langsung ke studio lewat WhatsApp.
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="oc-btn oc-btn-neutral mt-5 h-9 px-3.5 text-xs"
                    >
                      Reset pencarian
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--v2-border-muted)] overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
                    {filteredFaqs.map((item, idx) => {
                      const isOpen = openIndex === idx;
                      return (
                        <div key={item.q}>
                          <button
                            type="button"
                            onClick={() => setOpenIndex(isOpen ? null : idx)}
                            aria-expanded={isOpen}
                            className="comfort-target flex w-full cursor-pointer items-start gap-3.5 px-4 py-4 text-left transition-colors hover:bg-[var(--v2-row-hover)] md:gap-4 md:px-5"
                          >
                            <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="flex-1 text-[13px] font-semibold leading-relaxed text-[var(--v2-text-base)] md:text-[13.5px]">
                              {item.q}
                            </span>
                            <span
                              aria-hidden="true"
                              className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] font-mono text-xs text-[var(--v2-text-muted)]"
                            >
                              {isOpen ? '−' : '+'}
                            </span>
                          </button>
                          {isOpen && (
                            <div className="pb-4 pl-[3.1rem] pr-4 text-[13px] leading-relaxed text-[var(--v2-text-muted)] md:pl-[3.5rem] md:pr-5">
                              {item.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
