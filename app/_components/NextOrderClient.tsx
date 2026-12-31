'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Info } from '../../src/components/ui/d2-icons';
import { calculateQuote } from '../../src/lib/pricing';
import { Select } from '../../src/components/ui/Input';
import { analyzePrepressFile } from '../../src/lib/prepress';
import { rupiah } from '../../src/lib/format';
import type { Service } from '../../src/lib/types';

export function NextOrderClient({
  services,
  initialServiceId,
  initialWidth,
  initialHeight,
}: {
  services: Service[];
  initialServiceId?: string;
  initialWidth?: string;
  initialHeight?: string;
}) {
  const router = useRouter();
  const [serviceId, setServiceId] = useState(
    services.find((s) => s.id === initialServiceId)?.id ?? services[0]?.id ?? '',
  );
  const [name, setName] = useState('');
  const [wa, setWa] = useState('');
  const [brief, setBrief] = useState('');
  const [fileLink, setFileLink] = useState('');
  const [fileName, setFileName] = useState('');
  const [widthCm, setWidthCm] = useState(initialWidth || '300');
  const [heightCm, setHeightCm] = useState(initialHeight || '100');
  const [qty, setQty] = useState('1');
  const [designAck, setDesignAck] = useState(true);
  const [imageDims, setImageDims] = useState<{ w: number; h: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const service = services.find((s) => s.id === serviceId) ?? services[0];
  const quote = useMemo(() => {
    if (!service || service.price_from <= 0) return null;
    return calculateQuote(service, { qty, widthCm, heightCm, selected: {} });
  }, [service, qty, widthCm, heightCm]);

  const prepress = useMemo(() => {
    if (!fileName) return null;
    return analyzePrepressFile({
      fileName,
      widthPx: imageDims?.w ?? null,
      heightPx: imageDims?.h ?? null,
      widthCm,
      heightCm,
      category: service?.category,
      serviceId: service?.id,
    });
  }, [fileName, imageDims, widthCm, heightCm, service]);

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    if (!file.type.startsWith('image/')) {
      setImageDims(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageDims({ w: img.naturalWidth, h: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setImageDims(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          serviceId,
          name,
          wa,
          brief,
          fileLink,
          fileName,
          qty,
          widthCm,
          heightCm,
          designAck,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        trackingUrl?: string;
        order?: { code: string };
      };
      if (!res.ok) {
        setError(json.error || 'Gagal membuat pesanan.');
        return;
      }
      if (json.trackingUrl) {
        router.push(json.trackingUrl);
      } else if (json.order?.code) {
        router.push(`/lacak/${encodeURIComponent(json.order.code)}`);
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="oc-card space-y-4 p-5">
          <h2 className="text-base font-semibold text-[var(--v2-text-base)]">01. Spesifikasi Layanan</h2>
          <div className="block space-y-1 text-sm">
            <span className="font-medium text-[var(--v2-text-base)]">Layanan</span>
            <Select
              aria-label="Pilih layanan"
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          {service?.pricing_model === 'area' ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-[var(--v2-text-base)]">Lebar (cm)</span>
                <input
                  type="number"
                  min={1}
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                  className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-[var(--v2-text-base)]">Tinggi (cm)</span>
                <input
                  type="number"
                  min={1}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
                />
              </label>
            </div>
          ) : (
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-[var(--v2-text-base)]">Jumlah</span>
              <input
                type="number"
                min={service?.min_qty || 1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)]"
              />
            </label>
          )}

          {service?.category === 'design' && (
            <label className="flex items-start gap-2 text-xs text-[var(--v2-text-muted)]">
              <input
                type="checkbox"
                checked={designAck}
                onChange={(e) => setDesignAck(e.target.checked)}
                className="mt-0.5"
              />
              <span>Saya menyetujui spesifikasi &amp; alur revisi paket desain.</span>
            </label>
          )}
        </div>

        <div className="oc-card space-y-4 p-5">
          <h2 className="text-base font-semibold text-[var(--v2-text-base)]">02. File &amp; Cek Pre-Press</h2>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-[var(--v2-text-base)]">Pilih file lokal untuk cek PPI &amp; rasio</span>
            <input
              type="file"
              accept=".pdf,.ai,.cdr,.psd,.eps,.svg,.png,.jpg,.jpeg,.tif,.tiff,.webp,.zip"
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-[var(--v2-text-muted)] file:mr-3 file:rounded-[4px] file:border file:border-[var(--v2-border-base)] file:bg-[var(--v2-bg-layer-02)] file:px-3 file:py-2 file:text-xs file:font-medium file:text-[var(--v2-text-base)]"
            />
          </label>

          {prepress && (
            <ul className="space-y-1.5 rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs">
              {prepress.checks.map((item) => {
                const Icon =
                  item.tone === 'ok'
                    ? CheckCircle2
                    : item.tone === 'warn' || item.tone === 'bad'
                      ? AlertTriangle
                      : Info;
                const color =
                  item.tone === 'ok'
                    ? 'text-[var(--v2-success-fg)]'
                    : item.tone === 'warn'
                      ? 'text-[var(--v2-warning-fg)]'
                      : item.tone === 'bad'
                        ? 'text-[var(--v2-danger-fg)]'
                        : 'text-[var(--v2-text-muted)]';
                return (
                  <li key={item.key} className="flex items-start gap-2">
                    <Icon aria-hidden="true" className={`mt-0.5 size-3.5 shrink-0 ${color}`} />
                    <div>
                      <p className={`font-medium ${color}`}>{item.title}</p>
                      <p className="text-[11px] text-[var(--v2-text-faint)]">{item.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <label className="block space-y-1 text-sm">
            <span className="font-medium text-[var(--v2-text-base)]">Tautan Google Drive / cloud (opsional)</span>
            <input
              type="url"
              value={fileLink}
              onChange={(e) => setFileLink(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span className="font-medium text-[var(--v2-text-base)]">Brief / Catatan Pesanan</span>
            <textarea
              required
              minLength={5}
              rows={3}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Jelaskan detail warna, finishing, teks, atau ukuran khusus..."
              className="w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
          </label>
        </div>

        <div className="oc-card space-y-4 p-5">
          <h2 className="text-base font-semibold text-[var(--v2-text-base)]">03. Kontak Pemesan</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-[var(--v2-text-base)]">Nama Lengkap</span>
              <input
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 text-sm text-[var(--v2-text-base)]"
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium text-[var(--v2-text-base)]">Nomor WhatsApp</span>
              <input
                required
                value={wa}
                onChange={(e) => setWa(e.target.value)}
                placeholder="081234567890"
                className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
              />
            </label>
          </div>
        </div>
      </div>

      <aside className="oc-card h-fit space-y-4 p-5">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--v2-text-faint)]">Ringkasan Estimasi</p>
        <p className="text-base font-semibold text-[var(--v2-text-base)]">{service?.name}</p>
        <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--v2-text-base)]">
          {quote?.price != null ? rupiah(quote.price) : 'Sesuai brief'}
        </p>
        <p className="text-xs text-[var(--v2-text-faint)]">
          Total final dihitung ulang di server dari database layanan aktif.
        </p>
        {error && (
          <p role="alert" className="rounded-[4px] border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-2.5 text-xs text-[var(--v2-danger-fg)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="oc-btn-contrast inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[4px] px-4 text-sm font-semibold disabled:opacity-50"
        >
          {submitting ? 'Mengirim pesanan...' : 'Kirim Pesanan'}
        </button>
      </aside>
    </form>
  );
}
