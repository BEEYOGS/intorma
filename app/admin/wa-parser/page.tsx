'use client';

import { useMemo, useState } from 'react';
import { Copy } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { parseWaOrderText } from '../../../src/lib/wa-order-parser';
import { formatSlaCountdown } from '../../../src/lib/sla-countdown';

const SAMPLE = [
  'Nama: Budi Santoso',
  'WA: 0896-1760-7952',
  'Layanan: Spanduk Flexi 340g',
  'Ukuran: 300x100 cm',
  'Qty: 2 pcs',
  'Catatan: Mata ayam 6 titik, ambil sore',
].join('\n');

export default function AdminWaParserPage() {
  const [raw, setRaw] = useState(SAMPLE);
  const [deadline, setDeadline] = useState(() => new Date(Date.now() + 24 * 3_600_000).toISOString().slice(0, 16));
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => parseWaOrderText(raw), [raw]);
  const sla = useMemo(() => formatSlaCountdown(deadline ? new Date(deadline).toISOString() : null), [deadline]);

  const jsonText = useMemo(() => JSON.stringify(parsed, null, 2), [parsed]);

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <NextAdminShell title="Parser Order WA">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Parser Pesanan dari Chat WhatsApp</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Tempel teks order dari WhatsApp pelanggan untuk diekstrak otomatis menjadi data terstruktur &amp; hitung mundur tenggat SLA.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card space-y-4 p-6">
            <label className="block text-xs text-[var(--text-muted)]">
              Teks Chat Order WhatsApp
              <textarea
                rows={8}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs text-[var(--text-muted)]">
              Target Tenggat Selesai
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <p className={`font-mono text-xs font-semibold ${sla.overdue ? 'text-[var(--danger-fg)]' : sla.urgent ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>
              Status SLA: {sla.label}
            </p>
          </section>

          <section className="card space-y-4 p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Hasil Ekstraksi Terstruktur</h2>
              <button
                type="button"
                onClick={() => void copyJson()}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:border-[var(--accent)]"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                {copied ? 'Tersalin!' : 'Salin JSON'}
              </button>
            </div>
            <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
              <dt className="text-[var(--text-muted)]">Nama</dt>
              <dd className="font-medium">{parsed.name || '-'}</dd>
              <dt className="text-[var(--text-muted)]">WhatsApp</dt>
              <dd className="font-mono">{parsed.wa || '-'}</dd>
              <dt className="text-[var(--text-muted)]">Layanan</dt>
              <dd>{parsed.service || '-'}</dd>
              <dt className="text-[var(--text-muted)]">Ukuran</dt>
              <dd className="font-mono">{parsed.size || '-'}</dd>
              <dt className="text-[var(--text-muted)]">Qty</dt>
              <dd className="font-mono">{parsed.qty}</dd>
              <dt className="text-[var(--text-muted)]">Catatan</dt>
              <dd className="text-[var(--text-secondary)]">{parsed.note || '-'}</dd>
            </dl>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs text-[var(--text-secondary)]">
              {jsonText}
            </pre>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
