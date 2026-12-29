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
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--text-primary)]">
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
                <p className="mt-2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {String(filteredFaqs.length).padStart(2, '0')} dari {FAQS.length} pertanyaan
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[var(--bg-subtle)]">
          <div className="shell py-8 md:py-12">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="order-2 lg:order-1 lg:col-span-4">
                <div className="card p-5 md:sticky md:top-[calc(var(--header-h)+1rem)] md:p-6">
                  <p className="eyebrow">Masih bingung?</p>
                  <h2 className="mt-3 font-display text-lg font-semibold tracking-[-0.02em]">
                    Tanya langsung ke studio.
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    Ceritakan kebutuhanmu, kami bantu pilih layanan dan estimasi yang paling masuk
                    akal.
                  </p>
                  <div className="mt-5 space-y-2">
                    <a
                      href={waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi.')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm w-full"
                    >
                      <span>WhatsApp {settings.waDisplay}</span>
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </a>
                    <AppLink href="/order" className="btn btn-outline btn-sm w-full">
                      <span>Mulai pesan</span>
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </AppLink>
                  </div>
                  <p className="mt-4 border-t border-[var(--border)] pt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Senin–Sabtu · 09.00–20.00 WIB
                  </p>
                </div>
              </div>

              <div className="order-1 lg:order-2 lg:col-span-8">
                {filteredFaqs.length === 0 ? (
                  <div className="card p-8 text-center">
                    <p className="font-display text-lg font-semibold">Tidak ada yang cocok.</p>
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">
                      Coba kata kunci lain, atau tanyakan langsung ke studio lewat WhatsApp.
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="btn btn-outline btn-sm mt-5"
                    >
                      Reset pencarian
                    </button>
                  </div>
                ) : (
                  <div className="card divide-y divide-[var(--border)] overflow-hidden">
                    {filteredFaqs.map((item, idx) => {
                      const isOpen = openIndex === idx;
                      return (
                        <div key={item.q}>
                          <button
                            type="button"
                            onClick={() => setOpenIndex(isOpen ? null : idx)}
                            aria-expanded={isOpen}
                            className="comfort-target flex w-full items-start gap-3.5 px-4 py-5 text-left transition-colors hover:bg-[var(--surface-hover)] md:gap-4 md:px-6"
                          >
                            <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="flex-1 text-[13.5px] font-semibold leading-relaxed md:text-sm">
                              {item.q}
                            </span>
                            <span
                              aria-hidden="true"
                              className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-[var(--border)] font-mono text-xs text-[var(--text-secondary)]"
                            >
                              {isOpen ? '−' : '+'}
                            </span>
                          </button>
                          {isOpen && (
                            <div className="pb-5 pl-[3.4rem] pr-5 text-[13.5px] leading-relaxed text-[var(--text-secondary)] md:pl-16 md:pr-6 md:text-sm">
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
