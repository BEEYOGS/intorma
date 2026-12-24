'use client';

import { useMemo, useState } from 'react';
import { Plus, Printer, Trash2 } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { formatInvoiceNumber, terbilangRupiah } from '../../src/lib/invoice-number';
import { rupiah } from '../../src/lib/format';

interface LineItem {
  id: string;
  desc: string;
  qty: string;
  unitPrice: string;
}

export default function PenawaranPage() {
  const [client, setClient] = useState('PT Contoh Singkawang');
  const [includePpn, setIncludePpn] = useState(false);
  const [quoteNo] = useState(() => formatInvoiceNumber(1, new Date(), 'PNW/INT'));
  const [items, setItems] = useState<LineItem[]>([
    { id: '1', desc: 'Spanduk Flexi 300×100 cm + Mata Ayam', qty: '2', unitPrice: '90000' },
    { id: '2', desc: 'Stiker Chromo A3+ Kiss Cut', qty: '10', unitPrice: '15000' },
  ]);

  const subtotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0),
    [items],
  );
  const ppn = includePpn ? Math.round(subtotal * 0.11) : 0;
  const total = subtotal + ppn;

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-6 py-10 print:py-2">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Dokumen resmi
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Generator Surat Penawaran</h1>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            <Printer className="size-4" /> Cetak / PDF
          </button>
        </div>

        <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 print:rounded-none print:border-0 print:bg-white print:p-2 print:text-black">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5 print:border-zinc-300">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">in.torma</h2>
              <p className="text-xs text-[var(--text-secondary)] print:text-zinc-600">
                Studio Desain &amp; Cetak · Singkawang, Kalimantan Barat
              </p>
            </div>
            <div className="text-right font-mono text-xs">
              <p className="font-semibold">SURAT PENAWARAN</p>
              <p className="text-[var(--text-muted)] print:text-zinc-500">{quoteNo}</p>
            </div>
          </header>

          <div className="my-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase text-[var(--text-muted)] print:text-zinc-500">
                Kepada Yth.
              </p>
              <input
                value={client}
                onChange={(e) => setClient(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm font-semibold print:border-0 print:bg-transparent print:px-0"
              />
            </div>
            <div className="flex items-end sm:justify-end print:hidden">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={includePpn}
                  onChange={(e) => setIncludePpn(e.target.checked)}
                />
                Sertakan PPN 11%
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-[var(--border)] text-left font-mono text-[10px] uppercase text-[var(--text-muted)] print:border-zinc-300">
                <tr>
                  <th className="py-2">Deskripsi Item</th>
                  <th className="w-20 py-2">Qty</th>
                  <th className="w-32 py-2">Harga Satuan</th>
                  <th className="w-32 py-2 text-right">Subtotal</th>
                  <th className="w-10 py-2 print:hidden" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] print:divide-zinc-200">
                {items.map((it) => {
                  const sub = (Number(it.qty) || 0) * (Number(it.unitPrice) || 0);
                  return (
                    <tr key={it.id}>
                      <td className="py-2 pr-2">
                        <input
                          value={it.desc}
                          onChange={(e) =>
                            setItems((p) => p.map((x) => (x.id === it.id ? { ...x, desc: e.target.value } : x)))
                          }
                          className="min-h-9 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-xs print:border-0 print:bg-transparent print:px-0"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min={1}
                          value={it.qty}
                          onChange={(e) =>
                            setItems((p) => p.map((x) => (x.id === it.id ? { ...x, qty: e.target.value } : x)))
                          }
                          className="min-h-9 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2 text-xs tabular-nums print:border-0 print:bg-transparent print:px-0"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min={0}
                          value={it.unitPrice}
                          onChange={(e) =>
                            setItems((p) => p.map((x) => (x.id === it.id ? { ...x, unitPrice: e.target.value } : x)))
                          }
                          className="min-h-9 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2 font-mono text-xs print:border-0 print:bg-transparent print:px-0"
                        />
                      </td>
                      <td className="py-2 text-right font-mono text-xs tabular-nums">{rupiah(sub)}</td>
                      <td className="py-2 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}
                          aria-label="Hapus baris"
                          className="inline-flex size-8 cursor-pointer items-center justify-center rounded border border-[var(--border)] text-[var(--danger-fg)]"
                        >
                          <Trash2 className="size-3.5" />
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
            className="mt-3 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium print:hidden"
          >
            <Plus className="size-3.5" /> Tambah Baris
          </button>

          <div className="mt-6 space-y-1.5 border-t border-[var(--border)] pt-4 text-sm print:border-zinc-300">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)] print:text-zinc-600">Subtotal</span>
              <span className="font-mono tabular-nums">{rupiah(subtotal)}</span>
            </div>
            {includePpn && (
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)] print:text-zinc-600">PPN 11%</span>
                <span className="font-mono tabular-nums">{rupiah(ppn)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold print:border-zinc-300">
              <span>Total Penawaran</span>
              <span className="font-mono tabular-nums">{rupiah(total)}</span>
            </div>
            <p className="pt-1 text-xs italic text-[var(--text-muted)] print:text-zinc-600">
              Terbilang: {terbilangRupiah(total)}
            </p>
          </div>
        </article>
      </section>
    </NextShell>
  );
}
