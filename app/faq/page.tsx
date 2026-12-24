'use client';

import { useMemo, useState } from 'react';
import { Search } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { FAQS } from '../../src/lib/catalog-data';

export default function FaqPage() {
  const [query, setQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <NextShell>
      <section className="shell max-w-3xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Bantuan &amp; FAQ
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Pertanyaan yang sering ditanyakan</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Jawaban cepat seputar pemesanan, format file cetak, revisi, dan pembayaran.
          </p>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pertanyaan…"
            className="min-h-11 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4 text-sm"
          />
        </div>

        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {filtered.length === 0 ? (
            <li className="py-8 text-center text-sm text-[var(--text-muted)]">
              Tidak ada pertanyaan yang cocok dengan &ldquo;{query}&rdquo;.
            </li>
          ) : (
            filtered.map((faq, idx) => {
              const open = openIndex === idx;
              return (
                <li key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenIndex(open ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left"
                  >
                    <span className="text-sm font-medium sm:text-base">{faq.q}</span>
                    <span className="font-mono text-lg text-[var(--text-muted)]">
                      {open ? '−' : '+'}
                    </span>
                  </button>
                  {open && (
                    <p className="pb-4 pr-8 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {faq.a}
                    </p>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </section>
    </NextShell>
  );
}
