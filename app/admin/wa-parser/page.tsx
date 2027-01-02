'use client';

import { useMemo, useState } from 'react';
import { Copy } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { DateTimePicker } from '../../../src/components/ui/DatePicker';
import { parseWaOrderText } from '../../../src/lib/wa-order-parser';
import { formatSlaCountdown } from '../../../src/lib/sla-countdown';

const SAMPLE = [
  'Nama: Budi Santoso',
  'WA: 0812-0000-0000',
  'Layanan: Spanduk Flexi 340g',
  'Ukuran: 300x100 cm',
  'Qty: 2 pcs',
  'Catatan: Mata ayam 6 titik, ambil sore',
].join('\n');

function toLocalDatetimeInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminWaParserPage() {
  const [raw, setRaw] = useState(SAMPLE);
  const [deadline, setDeadline] = useState(() => toLocalDatetimeInput(Date.now() + 24 * 3_600_000));
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => parseWaOrderText(raw), [raw]);
  const sla = useMemo(
    () => formatSlaCountdown(deadline ? new Date(deadline).toISOString() : null),
    [deadline],
  );

  const jsonText = useMemo(() => JSON.stringify(parsed, null, 2), [parsed]);

  const copyJson = async () => {
    const result = await copyText(jsonText);
    if (result.ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <NextAdminShell title="Parser Order WA">
      <div className="space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Parser Pesanan dari Chat WhatsApp
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Tempel teks order dari WhatsApp pelanggan untuk diekstrak otomatis menjadi data terstruktur &amp; hitung mundur tenggat SLA.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Teks Chat Order WhatsApp
              <textarea
                rows={8}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                className="oc-input oc-chat-scrollbar mt-1 w-full rounded-[4px] p-3 font-mono text-xs"
              />
            </label>
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Target Tenggat Selesai
              <DateTimePicker
                aria-label="Target Tenggat Selesai"
                value={deadline}
                onChange={setDeadline}
                className="mt-1"
              />
            </label>
            <p
              className={`font-mono text-xs font-semibold tabular-nums ${
                sla.overdue
                  ? 'text-[var(--v2-danger-fg)]'
                  : sla.urgent
                    ? 'text-[var(--v2-warning-fg)]'
                    : 'text-[var(--v2-success-fg)]'
              }`}
            >
              Status SLA: {sla.label}
            </p>
          </section>

          <section className="oc-card space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                Hasil Ekstraksi Terstruktur
              </h2>
              <button
                type="button"
                onClick={() => void copyJson()}
                className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                {copied ? 'Tersalin!' : 'Salin JSON'}
              </button>
            </div>
            <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-xs">
              <dt className="text-[var(--v2-text-faint)]">Nama</dt>
              <dd className="font-medium text-[var(--v2-text-base)]">{parsed.name || '—'}</dd>
              <dt className="text-[var(--v2-text-faint)]">WhatsApp</dt>
              <dd className="font-mono tabular-nums text-[var(--v2-text-base)]">
                {parsed.wa || '—'}
              </dd>
              <dt className="text-[var(--v2-text-faint)]">Layanan</dt>
              <dd className="text-[var(--v2-text-base)]">{parsed.service || '—'}</dd>
              <dt className="text-[var(--v2-text-faint)]">Ukuran</dt>
              <dd className="font-mono tabular-nums text-[var(--v2-text-base)]">
                {parsed.size || '—'}
              </dd>
              <dt className="text-[var(--v2-text-faint)]">Qty</dt>
              <dd className="font-mono tabular-nums text-[var(--v2-text-base)]">{parsed.qty}</dd>
              <dt className="text-[var(--v2-text-faint)]">Catatan</dt>
              <dd className="text-[var(--v2-text-muted)]">{parsed.note || '—'}</dd>
            </dl>
            <pre className="oc-chat-scrollbar overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 font-mono text-xs text-[var(--v2-text-muted)]">
              {jsonText}
            </pre>
          </section>
        </div>
      </div>
    </NextAdminShell>
  );
}
