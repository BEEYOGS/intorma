import React, { useMemo, useState } from 'react';
import { Download, QrCode, ScanLine, TriangleAlert } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { FormField, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { hitungQr, modulPerMm, qrKePathSvg, sisiModul, type OpsiQr } from '../../lib/sticker/qr';
import {
  barcodeKePathSvg,
  bisaCode128,
  kodekanCode128,
  lebarBarcodeMm,
  peringatanBarcode,
} from '../../lib/sticker/barcode';
import { hitungGridKode, jumlahLembarKode, posisiSelKode } from '../../lib/sticker/grid-kode';
import { unduhBlob, zipTeks } from '../../lib/sticker/zip';

/**
 * Alat QR & Barcode: lembar cetak berisi banyak kode, satu per baris data.
 *
 * Dipakai untuk presensi undangan (satu QR per tamu), label produk (barcode
 * nomor SKU), kartu nama, dan sertifikat verifikasi. Semua keluar sebagai
 * VEKTOR (path), bukan bitmap — aman diperbesar di CorelDRAW tanpa font.
 */

type Mode = 'qr' | 'barcode';

const KOREKSI: ReadonlyArray<{ nilai: OpsiQr['koreksi']; label: string }> = [
  { nilai: 'L', label: 'L — 7%' },
  { nilai: 'M', label: 'M — 15% (disarankan)' },
  { nilai: 'Q', label: 'Q — 25%' },
  { nilai: 'H', label: 'H — 30%' },
];

const KERTAS = [
  { id: 'a4', label: 'A4 (21 × 29.7 cm)', widthMm: 210, heightMm: 297 },
  { id: '33x54', label: '33 × 54 cm (lembar stiker)', widthMm: 330, heightMm: 540 },
  { id: 'a3', label: 'A3 (29.7 × 42 cm)', widthMm: 297, heightMm: 420 },
];

const UKURAN_QR_MM = [15, 20, 25, 30, 40];
const UKURAN_BARCODE_MM = [30, 40, 50, 70];

function uraiBaris(teks: string): string[] {
  return teks
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const KELAS_TOMBOL_MODE =
  'inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';

export function AdminQrBarcodePage() {
  const { showToast } = useToast();
  const [mode, setMode] = useState<Mode>('qr');
  const [teks, setTeks] = useState('https://in-torma.vercel.app/hadir/0001');
  const [kertasId, setKertasId] = useState('a4');
  const [ukuranQr, setUkuranQr] = useState(20);
  const [koreksi, setKoreksi] = useState<OpsiQr['koreksi']>('M');
  const [ukuranBarcode, setUkuranBarcode] = useState(50);
  const [lebarModul, setLebarModul] = useState(0.33);
  const [garisPotong, setGarisPotong] = useState(true);
  const [sedang, setSedang] = useState(false);

  const kertas = KERTAS.find((k) => k.id === kertasId) ?? KERTAS[0];
  const daftar = useMemo(() => uraiBaris(teks), [teks]);

  const grid = useMemo(
    () =>
      hitungGridKode({
        kertasLebar: kertas.widthMm,
        kertasTinggi: kertas.heightMm,
        selLebar: mode === 'qr' ? ukuranQr : ukuranBarcode,
        selTinggi: mode === 'qr' ? ukuranQr + 8 : 20,
        jarak: 4,
        marginMin: 8,
      }),
    [kertas, mode, ukuranQr, ukuranBarcode],
  );

  /* Kode pertama sebagai pratinjau + sumber peringatan. */
  const qrPertama = useMemo(() => {
    if (mode !== 'qr' || !daftar[0]) return null;
    try {
      const qr = hitungQr(daftar[0], { koreksi });
      return { qr, mm: modulPerMm(qr, ukuranQr) };
    } catch {
      return null;
    }
  }, [mode, daftar, koreksi, ukuranQr]);

  const bcPertama = useMemo(() => {
    if (mode !== 'barcode' || !daftar[0] || !bisaCode128(daftar[0])) return null;
    const h = kodekanCode128(daftar[0]);
    return { h, lebar: lebarBarcodeMm(h, lebarModul) };
  }, [mode, daftar, lebarModul]);

  const peringatan = useMemo(() => {
    if (mode === 'qr' && qrPertama) {
      if (qrPertama.mm < 0.3) {
        return `Modul QR hanya ${qrPertama.mm.toFixed(2)} mm. Di bawah 0,3 mm banyak ponsel gagal memindai — perbesar kotak QR atau pendekkan isinya.`;
      }
      return null;
    }
    if (mode === 'barcode') return peringatanBarcode(lebarModul);
    return null;
  }, [mode, qrPertama, lebarModul]);

  const gagal = useMemo(
    () => (mode === 'barcode' ? daftar.filter((d) => !bisaCode128(d)) : []),
    [mode, daftar],
  );

  const ekspor = () => {
    if (daftar.length === 0) {
      showToast('Belum ada isi kode untuk dicetak.', 'error');
      return;
    }
    if (!grid.muat) {
      showToast('Ukuran sel lebih besar dari kertas. Perkecil ukuran kode.', 'error');
      return;
    }
    setSedang(true);
    try {
      const perLembar = grid.perLembar;
      const lembar = jumlahLembarKode(daftar.length, perLembar);
      const berkas: Record<string, string> = {};

      for (let h = 0; h < lembar; h++) {
        const isi: string[] = [];

        daftar.slice(h * perLembar, (h + 1) * perLembar).forEach((kode, i) => {
          const { x, y } = posisiSelKode(grid, i);
          const yKode = mode === 'qr' ? y : y + 3;

          if (mode === 'qr') {
            try {
              const qr = hitungQr(kode, { koreksi });
              const mm = modulPerMm(qr, ukuranQr);
              const sisi = sisiModul(qr) * mm;
              const d = qrKePathSvg(qr, { x: 0, y: 0, modulMm: mm });
              isi.push(
                `  <g transform="translate(${(x + (ukuranQr - sisi) / 2).toFixed(2)} ${y.toFixed(2)})">`,
                `    <rect width="${sisi.toFixed(2)}" height="${sisi.toFixed(2)}" fill="#ffffff" />`,
                `    <path d="${d}" fill="#000000" />`,
                '  </g>',
              );
            } catch {
              /* lewati; dilaporkan di UI */
            }
          } else if (bisaCode128(kode)) {
            const bc = kodekanCode128(kode);
            const d = barcodeKePathSvg(bc, {
              x: 0,
              y: 0,
              lebarModulMm: lebarModul,
              tinggiMm: 12,
            });
            isi.push(
              `  <g transform="translate(${x.toFixed(2)} ${yKode.toFixed(2)})">`,
              '    <rect width="100%" height="14" fill="#ffffff" />',
              `    <path d="${d}" fill="#000000" />`,
              '  </g>',
            );
          }

          if (garisPotong) {
            isi.push(
              `  <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${grid.selLebar}" height="${grid.selTinggi}" fill="none" stroke="#d1d5db" stroke-width="0.1" />`,
            );
          }
        });

        berkas[`kode-lembar-${h + 1}-dari-${lembar}.svg`] = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          `<svg xmlns="http://www.w3.org/2000/svg" width="${kertas.widthMm}mm" height="${kertas.heightMm}mm" viewBox="0 0 ${kertas.widthMm} ${kertas.heightMm}">`,
          '  <!-- Kode vektor: path, bukan bitmap. Aman diperbesar di CorelDRAW. -->',
          `  <rect width="${kertas.widthMm}" height="${kertas.heightMm}" fill="#ffffff" />`,
          ...isi,
          '</svg>',
        ].join('\n');
      }

      const nama = `kode-${daftar.length}-item`;
      if (lembar === 1) {
        unduhBlob(new Blob([Object.values(berkas)[0]], { type: 'image/svg+xml' }), `${nama}.svg`);
      } else {
        unduhBlob(zipTeks(berkas), `${nama}-${lembar}-lembar.zip`);
      }
      showToast(`Selesai: ${daftar.length} kode, ${lembar} lembar.`, 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Ekspor gagal.', 'error');
    } finally {
      setSedang(false);
    }
  };

  const pathPratinjau = useMemo(() => {
    if (mode === 'qr' && qrPertama) {
      return qrKePathSvg(qrPertama.qr, { x: 0, y: 0, modulMm: qrPertama.mm });
    }
    if (mode === 'barcode' && bcPertama) {
      return barcodeKePathSvg(bcPertama.h, { x: 0, y: 0, lebarModulMm: lebarModul, tinggiMm: 12 });
    }
    return '';
  }, [mode, qrPertama, bcPertama, lebarModul]);

  return (
    <AdminShell active="stiker" title="Alat QR & Barcode">
      <div className="space-y-4">
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Buat banyak kode sekaligus — satu kode per baris. Hasilnya SVG vektor, jadi aman
          diperbesar dan dibuka di CorelDRAW tanpa bertanya font.
        </p>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Jenis kode">
          <button
            type="button"
            onClick={() => setMode('qr')}
            aria-pressed={mode === 'qr'}
            className={
              KELAS_TOMBOL_MODE +
              (mode === 'qr'
                ? ' border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                : ' border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]')
            }
          >
            <QrCode className="size-4" aria-hidden="true" />
            QR Code
          </button>
          <button
            type="button"
            onClick={() => setMode('barcode')}
            aria-pressed={mode === 'barcode'}
            className={
              KELAS_TOMBOL_MODE +
              (mode === 'barcode'
                ? ' border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                : ' border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]')
            }
          >
            <ScanLine className="size-4" aria-hidden="true" />
            Barcode 128
          </button>
        </div>

        <FormField id="kode-teks" label="Isi kode (satu per baris)" hint={`${daftar.length} baris akan dicetak`}>
          <textarea
            id="kode-teks"
            value={teks}
            onChange={(e) => setTeks(e.target.value)}
            rows={5}
            className="comfort-target w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
            placeholder="https://in-torma.vercel.app/hadir/0001"
          />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="kode-kertas" label="Kertas">
            <Select id="kode-kertas" value={kertasId} onChange={(e) => setKertasId(e.target.value)}>
              {KERTAS.map((k) => (
                <option key={k.id} value={k.id}>{k.label}</option>
              ))}
            </Select>
          </FormField>

          {mode === 'qr' ? (
            <>
              <FormField id="kode-ukuran" label="Ukuran QR">
                <Select id="kode-ukuran" value={ukuranQr} onChange={(e) => setUkuranQr(Number(e.target.value))}>
                  {UKURAN_QR_MM.map((u) => (
                    <option key={u} value={u}>{u} mm</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="kode-koreksi" label="Koreksi galat">
                <Select
                  id="kode-koreksi"
                  value={koreksi}
                  onChange={(e) => setKoreksi(e.target.value as OpsiQr['koreksi'])}
                >
                  {KOREKSI.map((k) => (
                    <option key={k.nilai} value={k.nilai}>{k.label}</option>
                  ))}
                </Select>
              </FormField>
            </>
          ) : (
            <>
              <FormField id="kode-ukuran-bc" label="Lebar barcode">
                <Select
                  id="kode-ukuran-bc"
                  value={ukuranBarcode}
                  onChange={(e) => setUkuranBarcode(Number(e.target.value))}
                >
                  {UKURAN_BARCODE_MM.map((u) => (
                    <option key={u} value={u}>{u} mm</option>
                  ))}
                </Select>
              </FormField>
              <FormField id="kode-modul" label="Lebar modul">
                <Select id="kode-modul" value={lebarModul} onChange={(e) => setLebarModul(Number(e.target.value))}>
                  {[0.25, 0.33, 0.5, 1].map((m) => (
                    <option key={m} value={m}>{m} mm</option>
                  ))}
                </Select>
              </FormField>
            </>
          )}
        </div>

        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={garisPotong}
            onChange={(e) => setGarisPotong(e.target.checked)}
            className="size-4"
          />
          Garis potong tipis di sekeliling sel
        </label>

        {peringatan && (
          <p
            role="status"
            className="flex max-w-2xl items-start gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-xs leading-relaxed text-[var(--text-primary)]"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{peringatan}</span>
          </p>
        )}

        {gagal.length > 0 && (
          <p
            role="status"
            className="max-w-2xl rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)]"
          >
            {gagal.length} baris tidak bisa dikodekan Code 128 (hanya ASCII 32–126 yang didukung):
            {' '}
            <code className="font-mono">{gagal.slice(0, 3).join(', ')}</code>
          </p>
        )}

        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
          <p className="eyebrow">Pratinjau kode pertama</p>
          {pathPratinjau ? (
            <div className="mt-3 flex justify-center">
              <svg
                viewBox={
                  mode === 'qr'
                    ? `0 0 ${sisiModul(qrPertama!.qr) * qrPertama!.mm} ${sisiModul(qrPertama!.qr) * qrPertama!.mm}`
                    : `0 0 ${bcPertama!.lebar} 12`
                }
                className={mode === 'qr' ? 'h-auto w-40' : 'h-auto w-full max-w-md'}
                role="img"
                aria-label={`Pratinjau ${mode === 'qr' ? 'QR Code' : 'Barcode 128'} untuk data pertama`}
              >
                <rect width="100%" height="100%" fill="#ffffff" />
                <path d={pathPratinjau} fill="#000000" />
              </svg>
            </div>
          ) : (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {mode === 'qr'
                ? 'Isi tidak bisa dijadikan QR — mungkin terlalu panjang untuk koreksi galat ini.'
                : 'Isi tidak bisa dikodekan sebagai Code 128.'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={ekspor} disabled={sedang || daftar.length === 0 || !grid.muat}>
            <Download className="size-4" aria-hidden="true" />
            {sedang ? 'Menyiapkan…' : `Ekspor ${daftar.length} kode`}
          </Button>
          <span className="text-xs text-[var(--text-muted)]">
            {grid.muat
              ? `${grid.kolom} × ${grid.baris} = ${grid.perLembar} kode per lembar · ${jumlahLembarKode(daftar.length, grid.perLembar)} lembar`
              : 'Ukuran sel lebih besar dari kertas.'}
          </span>
        </div>
      </div>
    </AdminShell>
  );
}
