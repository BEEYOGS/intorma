'use client';

import { useMemo, useState } from 'react';
import { Copy, ExternalLink } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { Select } from '../../../src/components/ui/Input';
import {
  WA_TEMPLATE_LABELS,
  buildWaDirectLink,
  renderWaTemplate,
  type WaTemplateKey,
} from '../../../src/lib/wa-templates';
import { digitsOnly, formatIdInput } from '../../../src/lib/format';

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
    const result = await copyText(preview);
    if (result.ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <NextAdminShell title="Template WA">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Studio Template WhatsApp
        </h1>
        <p className="text-xs text-[var(--v2-text-muted)]">
          Susun pesan resmi <strong className="text-[var(--v2-text-base)]">in.torma</strong> dengan format konsisten, salin cepat, atau buka langsung di WhatsApp.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="oc-card space-y-3 p-5">
          <div>
            <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Jenis Template</span>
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
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nama pelanggan"
              className="oc-input h-10 rounded-[4px] px-3 text-sm"
            />
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Kode order"
              className="oc-input h-10 rounded-[4px] px-3 font-mono text-xs tabular-nums"
            />
            <input
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder="Nama layanan"
              className="oc-input h-10 rounded-[4px] px-3 text-sm"
            />
            <input
              type="text"
              inputMode="numeric"
              value={formatIdInput(totalPrice)}
              onChange={(e) => setTotalPrice(digitsOnly(e.target.value))}
              placeholder="Total harga (Rp)"
              className="oc-input h-10 rounded-[4px] px-3 font-mono text-sm tabular-nums"
            />
          </div>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Nomor tujuan WA (opsional, mis. 0812…)"
            className="oc-input h-10 w-full rounded-[4px] px-3 font-mono text-xs"
          />
        </section>

        <section className="oc-card flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between text-xs text-[var(--v2-text-faint)]">
            <span className="font-mono uppercase tracking-wide">Pratinjau Pesan</span>
            <span className="font-mono tabular-nums">{preview.length} karakter</span>
          </div>
          <pre className="oc-chat-scrollbar flex-1 whitespace-pre-wrap rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 font-sans text-sm leading-relaxed text-[var(--v2-text-base)]">
            {preview}
          </pre>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-4 text-xs font-semibold"
            >
              <Copy className="size-3.5" /> {copied ? 'Tersalin!' : 'Salin Pesan'}
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center gap-1.5 rounded-[4px] px-4 text-xs font-medium"
              >
                <ExternalLink className="size-3.5" /> Buka di WhatsApp
              </a>
            )}
          </div>
        </section>
      </div>
    </NextAdminShell>
  );
}
