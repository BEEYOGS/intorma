'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, QrCode } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { Select } from '../../../src/components/ui/Input';

export default function AdminQrPage() {
  const [text, setText] = useState('https://in-torma.vercel.app/lacak');
  const [size, setSize] = useState('512');
  const [fg, setFg] = useState('#09090b');
  const [bg, setBg] = useState('#ffffff');
  const [dataUrl, setDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const value = text.trim();
    if (!value) {
      setDataUrl('');
      return;
    }
    let alive = true;
    QRCode.toDataURL(value, {
      width: Number(size) || 512,
      margin: 2,
      color: { dark: fg, light: bg },
    })
      .then((url) => {
        if (alive) setDataUrl(url);
      })
      .catch(() => {
        if (alive) setDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [text, size, fg, bg]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `intorma-qr-${size}px.png`;
    a.click();
  };

  const handleCopy = async () => {
    const result = await copyText(text);
    if (result.ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const presets = [
    { label: 'Beranda in.torma', value: 'https://in-torma.vercel.app' },
    { label: 'Lacak Pesanan', value: 'https://in-torma.vercel.app/lacak' },
    { label: 'Formulir Order', value: 'https://in-torma.vercel.app/order' },
    { label: 'Katalog Layanan', value: 'https://in-torma.vercel.app/katalog' },
  ];

  return (
    <NextAdminShell title="QR & Barcode">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Generator QR Code
        </h1>
        <p className="text-xs text-[var(--v2-text-muted)]">
          Buat QR Code siap cetak untuk label kemasan, nota, spanduk, atau tautan lacak pesanan.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="oc-card space-y-4 p-5">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--v2-text-muted)]">Tautan atau Teks</span>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="https://in-torma.vercel.app/lacak/INT-..."
              className="oc-input w-full rounded-[4px] p-3 font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setText(p.value)}
                className="cursor-pointer rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1 text-[11px] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Ukuran PNG</span>
              <Select
                aria-label="Ukuran PNG"
                value={size}
                onChange={(e) => setSize(e.target.value)}
              >
                <option value="256">256 px</option>
                <option value="512">512 px</option>
                <option value="1024">1024 px</option>
                <option value="2048">2048 px (Cetak)</option>
              </Select>
            </div>
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Warna Modul
              <input
                type="color"
                value={fg}
                onChange={(e) => setFg(e.target.value)}
                className="mt-1 h-10 w-full cursor-pointer rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1"
              />
            </label>
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Warna Latar
              <input
                type="color"
                value={bg}
                onChange={(e) => setBg(e.target.value)}
                className="mt-1 h-10 w-full cursor-pointer rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-1"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!dataUrl}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
            >
              <Download className="size-3.5" /> Unduh PNG
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-4 text-xs font-medium"
            >
              <Copy className="size-3.5" /> {copied ? 'Tersalin!' : 'Salin Teks'}
            </button>
          </div>
        </div>

        <div className="oc-card flex flex-col items-center justify-center gap-3 p-8">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="Pratinjau QR Code"
              className="max-h-72 w-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-white p-2"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-[var(--v2-text-faint)]">
              <QrCode className="size-10 opacity-40" />
              <p className="text-xs">Masukkan tautan atau teks untuk membuat QR Code.</p>
            </div>
          )}
          <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
            {size} × {size} px · PNG
          </p>
        </div>
      </div>
    </NextAdminShell>
  );
}
