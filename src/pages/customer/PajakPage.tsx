import { useMemo, useState } from 'react';
import { AppLink } from '../../lib/router';
import { FileText } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { calculateTaxInvoice } from '../../lib/tax-invoice';
import { buildVCard } from '../../lib/qr-vcard';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

export function PajakPage() {
  const [amount, setAmount] = useState('5000000');
  const [ppnRate, setPpnRate] = useState('11');
  const [included, setIncluded] = useState(false);
  const [pph23, setPph23] = useState(true);

  const [vcName, setVcName] = useState('');
  const [vcOrg, setVcOrg] = useState('');
  const [vcPhone, setVcPhone] = useState('');
  const [vcEmail, setVcEmail] = useState('');

  const tax = useMemo(
    () =>
      calculateTaxInvoice({
        amount: Number.parseInt(digitsOnly(amount), 10) || 0,
        ppnRatePercent: Number(ppnRate) || 11,
        ppnIncluded: included,
        applyPph23: pph23,
      }),
    [amount, ppnRate, included, pph23],
  );

  const vcardText = useMemo(
    () => buildVCard({ fullName: vcName, org: vcOrg, phone: vcPhone, email: vcEmail }),
    [vcName, vcOrg, vcPhone, vcEmail],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-10 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <FileText className="size-3.5" aria-hidden="true" />
            Alat bantu klien instansi &amp; korporat
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Simulasi PPN/PPh 23 &amp; vCard Kartu Nama</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Hitung rincian faktur pajak pengadaan cetak instansi serta buat teks vCard 3.0 siap pakai untuk QR kartu nama digital.
          </p>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Kalkulator PPN &amp; PPh 23</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">
                Nominal Transaksi (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(amount)}
                  onChange={(e) => setAmount(digitsOnly(e.target.value))}
                  className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Tarif PPN (%)
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={ppnRate}
                  onChange={(e) => setPpnRate(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIncluded((v) => !v)}
                className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${
                  included ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'
                }`}
              >
                {included ? 'Harga Sudah Termasuk PPN' : 'Harga Belum Termasuk PPN'}
              </button>
              <button
                type="button"
                onClick={() => setPph23((v) => !v)}
                className={`min-h-11 cursor-pointer rounded-[4px] border px-3 text-xs font-medium ${
                  pph23 ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]' : 'border-[var(--v2-border-muted)] text-[var(--v2-text-muted)]'
                }`}
              >
                {pph23 ? '✓ ' : ''}Potong PPh 23 (2%)
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-2 rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-5 text-sm">
            <div className="flex justify-between">
              <span className="text-[var(--v2-text-muted)]">DPP (Dasar Pengenaan)</span>
              <span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(tax.dpp)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--v2-text-muted)]">PPN ({ppnRate || 0}%)</span>
              <span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(tax.ppnAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--v2-text-muted)]">Total Bruto Faktur</span>
              <span className="font-mono tabular-nums text-[var(--v2-text-base)]">{rupiah(tax.grossTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--v2-text-muted)]">Potongan PPh 23</span>
              <span className="font-mono tabular-nums text-[var(--v2-warning-fg)]">-{rupiah(tax.pph23Amount)}</span>
            </div>
            <div className="mt-2 flex items-baseline justify-between border-t border-[var(--v2-border-muted)] pt-3">
              <span className="font-semibold text-[var(--v2-text-base)]">Total Bayar Bersih</span>
              <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                {rupiah(tax.netPayable)}
              </span>
            </div>
          </div>
        </div>

        <div className="oc-card grid gap-6 p-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--v2-text-base)]">Generator Payload vCard 3.0</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-faint)]">
                Nama Lengkap
                <input value={vcName} onChange={(e) => setVcName(e.target.value)} placeholder="Nama lengkap" className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Instansi / Usaha
                <input value={vcOrg} onChange={(e) => setVcOrg(e.target.value)} placeholder="Nama instansi / usaha" className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Nomor Telepon
                <input value={vcPhone} onChange={(e) => setVcPhone(e.target.value)} placeholder="+62812xxxxxxxx" className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]" />
              </label>
              <label className="text-xs text-[var(--v2-text-faint)]">
                Email
                <input value={vcEmail} onChange={(e) => setVcEmail(e.target.value)} placeholder="nama@domain.com" className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]" />
              </label>
            </div>
          </div>
          <pre className="oc-chat-scrollbar overflow-x-auto rounded-[6px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 font-mono text-xs leading-relaxed text-[var(--v2-text-muted)]">
            {vcardText}
          </pre>
        </div>

        <div className="flex flex-wrap gap-3">
          <AppLink
            href="/penawaran"
            className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold"
          >
            Buat Surat Penawaran PDF
          </AppLink>
          <AppLink
            href="/order"
            className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium"
          >
            Lanjut ke Formulir Order
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
