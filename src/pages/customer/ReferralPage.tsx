import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Users } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { calculateReferralReward } from '../../lib/referral-reward';
import { addStudioWorkdays } from '../../lib/workday-eta';
import { filterFaqEntries } from '../../lib/faq-search';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function ReferralPage() {
  const [friendAmount, setFriendAmount] = useState('400000');
  const [faqQuery, setFaqQuery] = useState('');

  const reward = useMemo(() => calculateReferralReward(Number.parseInt(digitsOnly(friendAmount), 10) || 0), [friendAmount]);
  const estDate = useMemo(() => addStudioWorkdays(new Date(), 2), []);
  const faqs = useMemo(() => filterFaqEntries(faqQuery), [faqQuery]);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Users className="size-3.5" aria-hidden="true" />
            Program ajak teman
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Referral Bonus &amp; Tanya Jawab Cepat</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Ajak teman cetak di in.torma Singkawang: keduanya hemat 5% (minimal order Rp100.000).
          </p>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Simulasi Bonus Referral</h2>
            <label className="block text-xs text-[var(--v2-text-faint)]">
              Nominal Order Pertama Teman (Rp)
              <input
                type="text"
                inputMode="numeric"
                value={formatIdInput(friendAmount)}
                onChange={(e) => setFriendAmount(digitsOnly(e.target.value))}
                className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
            <p className="text-xs text-[var(--v2-text-faint)]">
              Estimasi selesai order reguler (2 hari kerja):{' '}
              <strong className="text-[var(--v2-text-base)]">
                {estDate.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}
              </strong>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Bonus Pengajak</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-success-fg)]">
                {rupiah(reward.referrerBonus)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)]">Diskon Teman</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                {rupiah(reward.friendDiscount)}
              </p>
            </div>
            <p className="col-span-2 text-[11px] text-[var(--v2-text-faint)]">
              {reward.eligible ? 'Memenuhi syarat bonus (maks Rp50.000 pengajak / Rp35.000 teman).' : 'Minimal pesanan pertama Rp100.000 untuk mengaktifkan bonus.'}
            </p>
          </div>
        </div>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight text-[var(--v2-text-base)]">Cari Jawaban Cepat (FAQ)</h2>
            <input
              aria-label="Cari FAQ"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Ketik kata kunci: qris, dpi, jam…"
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-xs text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] sm:w-64"
            />
          </div>
          <div className="space-y-3">
            {faqs.map((item) => (
              <div key={item.q} className="oc-card space-y-1 p-4">
                <h3 className="text-sm font-semibold text-[var(--v2-text-base)]">{item.q}</h3>
                <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">{item.a}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <AppLink href="/order" className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold">
            Pesan Sekarang
          </AppLink>
          <AppLink href="/alat" className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium">
            Lihat Semua Alat Cetak
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
