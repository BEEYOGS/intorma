'use client';

import { useMemo, useState } from 'react';
import { Copy, ExternalLink } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import {
  WA_TEMPLATE_LABELS,
  buildWaDirectLink,
  renderWaTemplate,
  type WaTemplateKey,
} from '../../../src/lib/wa-templates';

export default function AdminTemplateWaPage() {
  const [templateKey, setTemplateKey] = useState<WaTemplateKey>('order_received');
  const [phone, setPhone] = useState('');
  const [customerName, setCustomerName] = useState('Budi');
  const [code, setCode] = useState('INT-011226001');
  const [serviceName, setServiceName] = useState('Spanduk Flexi');
  const [totalPrice, setTotalPrice] = useState('150000');
  const [copied, setCopied] = useState(false);

  const preview = useMemo(
    () =>
      renderWaTemplate(templateKey, {
        code,
        customerName,
        serviceName,
        totalPrice: totalPrice ? Number(totalPrice) : null,
        trackUrl: `https://in-torma.vercel.app/lacak/${code}`,
        accUrl: `https://in-torma.vercel.app/acc/TOKEN`,
      }),
    [templateKey, code, customerName, serviceName, totalPrice],
  );
  const waUrl = buildWaDirectLink(phone, preview);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(preview).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <NextAdminShell title="Template WA">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Studio Template WhatsApp</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Susun pesan resmi <strong>in.torma</strong> dengan format konsisten, salin cepat, atau buka langsung di WhatsApp.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-3 p-5">
          <div>
            <span className="mb-1 block text-xs text-[var(--text-muted)]">Jenis Template</span>
            <Select
              aria-label="Jenis template"
              value={templateKey}
              onChange={(e) => setTemplateKey(e.target.value as WaTemplateKey)}
            >
              {(Object.keys(WA_TEMPLATE_LABELS) as WaTemplateKey[]).map((k) => (
                <option key={k} value={k}>
                  {WA_TEMPLATE_LABELS[k]}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nama pelanggan" className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm" />
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode order" className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-xs" />
            <input value={serviceName} onChange={(e) => setServiceName(e.target.value)} placeholder="Nama layanan" className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm" />
            <input type="number" value={totalPrice} onChange={(e) => setTotalPrice(e.target.value)} placeholder="Total harga (Rp)" className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm" />
          </div>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nomor tujuan WA (opsional, mis. 0812...)" className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm" />
        </section>

        <section className="card flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-mono uppercase tracking-wide">Pratinjau Pesan</span>
            <span className="font-mono">{preview.length} karakter</span>
          </div>
          <pre className="flex-1 whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 font-sans text-sm leading-relaxed">
            {preview}
          </pre>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
            >
              <Copy className="size-4" /> {copied ? 'Tersalin!' : 'Salin Pesan'}
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-4 text-xs font-medium hover:bg-[var(--surface-hover)]"
              >
                <ExternalLink className="size-4" /> Buka di WhatsApp
              </a>
            )}
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
