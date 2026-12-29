'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Users } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { calculateReferralReward } from '../../src/lib/referral-reward';
import { addStudioWorkdays } from '../../src/lib/workday-eta';
import { filterFaqEntries } from '../../src/lib/faq-search';
import { rupiah } from '../../src/lib/format';

export default function ReferralPage() {
  const [friendAmount, setFriendAmount] = useState('400000');
  const [faqQuery, setFaqQuery] = useState('');

  const reward = useMemo(() => calculateReferralReward(Number(friendAmount) || 0), [friendAmount]);
  const estDate = useMemo(() => addStudioWorkdays(new Date(), 2), []);
  const faqs = useMemo(() => filterFaqEntries(faqQuery), [faqQuery]);

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Users className="size-3.5" aria-hidden="true" />
            Program ajak teman
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Referral Bonus &amp; Tanya Jawab Cepat</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Ajak teman cetak di in.torma Singkawang: keduanya hemat 5% (minimal order Rp100.000).
          </p>
        </div>

        <div className="card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold">Simulasi Bonus Referral</h2>
            <label className="block text-xs text-[var(--text-muted)]">
              Nominal Order Pertama Teman (Rp)
              <input
                type="number"
                min={0}
                step={50000}
                value={friendAmount}
                onChange={(e) => setFriendAmount(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <p className="text-xs text-[var(--text-muted)]">
              Estimasi selesai order reguler (2 hari kerja):{' '}
              <strong className="text-[var(--text-primary)]">
                {estDate.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}
              </strong>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Bonus Pengajak</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--success-fg)] tabular-nums">
                {rupiah(reward.referrerBonus)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Diskon Teman</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent)] tabular-nums">
                {rupiah(reward.friendDiscount)}
              </p>
            </div>
            <p className="col-span-2 text-[11px] text-[var(--text-muted)]">
              {reward.eligible ? 'Memenuhi syarat bonus (maks Rp50.000 pengajak / Rp35.000 teman).' : 'Minimal pesanan pertama Rp100.000 untuk mengaktifkan bonus.'}
            </p>
          </div>
        </div>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight">Cari Jawaban Cepat (FAQ)</h2>
            <input
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Ketik kata kunci: qris, dpi, jam…"
              className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs sm:w-64"
            />
          </div>
          <div className="space-y-3">
            {faqs.map((item) => (
              <div key={item.q} className="card space-y-1 p-4">
                <h3 className="text-sm font-semibold">{item.q}</h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link href="/order" className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]">
            Pesan Sekarang
          </Link>
          <Link href="/alat" className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]">
            Lihat Semua Alat Cetak
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
