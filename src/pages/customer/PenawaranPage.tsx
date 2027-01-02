import { useMemo, useState } from 'react';
import { Plus, Printer, Trash2 } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { formatInvoiceNumber, terbilangRupiah } from '../../lib/invoice-number';
import { digitsOnly, formatIdInput, rupiah } from '../../lib/format';

interface LineItem {
  id: string;
  desc: string;
  qty: string;
  unitPrice: string;
}

export function PenawaranPage() {
  const [client, setClient] = useState('PT Contoh Singkawang');
  const [includePpn, setIncludePpn] = useState(false);
  const [quoteNo] = useState(() => formatInvoiceNumber(1, new Date(), 'PNW/INT'));
  const [items, setItems] = useState<LineItem[]>([
    { id: '1', desc: 'Spanduk Flexi 300×100 cm + Mata Ayam', qty: '2', unitPrice: '90000' },
    { id: '2', desc: 'Stiker Chromo A3+ Kiss Cut', qty: '10', unitPrice: '15000' },
  ]);

  const subtotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number.parseInt(digitsOnly(it.unitPrice), 10) || 0), 0),
    [items],
  );
  const ppn = includePpn ? Math.round(subtotal * 0.11) : 0;
  const total = subtotal + ppn;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-6 py-10 print:py-2">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
              Dokumen resmi
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">Generator Surat Penawaran</h1>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="oc-btn-contrast inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[4px] px-4 text-sm font-semibold"
          >
            <Printer className="size-4" aria-hidden="true" /> Cetak / PDF
          </button>
        </div>

        <article className="oc-card p-6 sm:p-8 print:rounded-none print:border-0 print:bg-white print:p-2 print:text-black">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--v2-border-muted)] pb-5 print:border-zinc-300">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">in.torma</h2>
              <p className="text-xs text-[var(--v2-text-muted)] print:text-zinc-600">
                Studio Desain &amp; Cetak · Singkawang, Kalimantan Barat
              </p>
            </div>
            <div className="text-right font-mono text-xs tabular-nums">
              <p className="font-semibold">SURAT PENAWARAN</p>
              <p className="text-[var(--v2-text-faint)] print:text-zinc-500">{quoteNo}</p>
            </div>
          </header>

          <div className="my-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--v2-text-faint)] print:text-zinc-500">
                Kepada Yth.
              </p>
              <input
                aria-label="Nama klien"
                value={client}
                onChange={(e) => setClient(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm font-semibold text-[var(--v2-text-base)] print:min-h-0 print:border-0 print:bg-transparent print:px-0 print:text-black"
              />
            </div>
            <div className="flex items-end sm:justify-end print:hidden">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[var(--v2-text-muted)]">
                <input
                  type="checkbox"
                  checked={includePpn}
                  onChange={(e) => setIncludePpn(e.target.checked)}
                />
                Sertakan PPN 11%
              </label>
            </div>
          </div>

          <div className="overflow-x-auto oc-chat-scrollbar">
            <table className="w-full min-w-[540px] text-sm">
              <thead className="border-b border-[var(--v2-border-muted)] text-left font-mono text-[10px] uppercase text-[var(--v2-text-faint)] print:border-zinc-300">
                <tr>
                  <th className="py-2">Deskripsi Item</th>
                  <th className="w-20 py-2">Qty</th>
                  <th className="w-36 py-2">Harga Satuan</th>
                  <th className="w-32 py-2 text-right">Subtotal</th>
                  <th className="w-11 py-2 print:hidden" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)] print:divide-zinc-200">
                {items.map((it) => {
                  const sub = (Number(it.qty) || 0) * (Number.parseInt(digitsOnly(it.unitPrice), 10) || 0);
                  return (
                    <tr key={it.id}>
                      <td className="py-2 pr-2">
                        <input
                          aria-label="Deskripsi item"
                          value={it.desc}
                          onChange={(e) =>
                            setItems((p) => p.map((x) => (x.id === it.id ? { ...x, desc: e.target.value } : x)))
                          }
                          className="min-h-10 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 text-xs text-[var(--v2-text-base)] print:min-h-0 print:border-0 print:bg-transparent print:px-0 print:text-black"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          aria-label="Qty"
                          type="number"
                          min={1}
                          value={it.qty}
                          onChange={(e) =>
                            setItems((p) => p.map((x) => (x.id === it.id ? { ...x, qty: e.target.value } : x)))
                          }
                          className="min-h-10 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 font-mono text-xs tabular-nums text-[var(--v2-text-base)] print:min-h-0 print:border-0 print:bg-transparent print:px-0 print:text-black"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          aria-label="Harga satuan"
                          type="text"
                          inputMode="numeric"
                          value={formatIdInput(it.unitPrice)}
                          onChange={(e) =>
                            setItems((p) => p.map((x) => (x.id === it.id ? { ...x, unitPrice: digitsOnly(e.target.value) } : x)))
                          }
                          className="min-h-10 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2 font-mono text-xs tabular-nums text-[var(--v2-text-base)] print:min-h-0 print:border-0 print:bg-transparent print:px-0 print:text-black"
                        />
                      </td>
                      <td className="py-2 text-right font-mono text-xs tabular-nums">{rupiah(sub)}</td>
                      <td className="py-2 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}
                          aria-label="Hapus baris"
                          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-[4px] border border-[var(--v2-danger-border)] text-[var(--v2-danger-fg)] hover:bg-[var(--v2-danger-bg)]"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() =>
              setItems((p) => [...p, { id: String(Date.now()), desc: '', qty: '1', unitPrice: '0' }])
            }
            className="oc-btn-neutral mt-3 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium print:hidden"
          >
            <Plus className="size-3.5" aria-hidden="true" /> Tambah Baris
          </button>

          <div className="mt-6 space-y-1.5 border-t border-[var(--v2-border-muted)] pt-4 text-sm print:border-zinc-300">
            <div className="flex justify-between">
              <span className="text-[var(--v2-text-muted)] print:text-zinc-600">Subtotal</span>
              <span className="font-mono tabular-nums">{rupiah(subtotal)}</span>
            </div>
            {includePpn && (
              <div className="flex justify-between">
                <span className="text-[var(--v2-text-muted)] print:text-zinc-600">PPN 11%</span>
                <span className="font-mono tabular-nums">{rupiah(ppn)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[var(--v2-border-muted)] pt-2 text-base font-bold print:border-zinc-300">
              <span>Total Penawaran</span>
              <span className="font-mono tabular-nums">{rupiah(total)}</span>
            </div>
            <p className="pt-1 text-xs italic text-[var(--v2-text-faint)] print:text-zinc-600">
              Terbilang: {terbilangRupiah(total)}
            </p>
          </div>
        </article>
      </section>
          </main>
      <Footer />
    </div>
  );
}
