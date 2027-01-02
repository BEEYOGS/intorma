import React, { useMemo, useState } from 'react';
import { Download, QrCode, ScanLine, TriangleAlert } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { FormField, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { qrKePathSvg, modulPerMm, sisiModul, hitungQr, type OpsiQr } from '../../lib/sticker/qr';
import { barcodeKePathSvg, bisaCode128, kodekanCode128, lebarBarcodeMm } from '../../lib/sticker/barcode';
import { buatLembarQr, peringatanQr, type DataQr } from '../../lib/sticker/lembar-qr';
import { buatLembarBarcode, type DataBarcode } from '../../lib/sticker/lembar-barcode';
import { hitungGridKode, keTataLetakKode, jumlahLembarKode } from '../../lib/sticker/grid-kode';
import { peringatanBarcode } from '../../lib/sticker/barcode';
import { unduhBlob, zipTeks } from '../../lib/sticker/zip';

/**
 * Alat QR & Barcode: lembar cetak berisi banyak kode, satu per baris data.
 *
 * Halaman ini tipis dengan sengaja: seluruh geometri & SVG dibangun oleh modul
 * yang diuji terpisah (`grid-kode.ts`, `lembar-qr.ts`, `lembar-barcode.ts`).
 * Yang tinggal di sini hanya pemilihan opsi dan pemicu unduhan.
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
const UKURAN_BARCODE_MM = [40, 50, 60, 80];

const KELAS_TOMBOL_MODE =
  'inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)]';

/** Buang baris kosong dan spasi berlebih dari kotak teks. */
export function uraiBarisKode(teks: string): string[] {
  return teks
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function AdminQrBarcodePage() {
  const { showToast } = useToast();
  const [mode, setMode] = useState<Mode>('qr');
  const [teks, setTeks] = useState('https://in-torma.vercel.app/hadir/0001');
  const [kertasId, setKertasId] = useState('a4');
  const [ukuranQr, setUkuranQr] = useState(20);
  const [koreksi, setKoreksi] = useState<OpsiQr['koreksi']>('M');
  const [lebarSelBarcode, setLebarSelBarcode] = useState(50);
  const [lebarModul, setLebarModul] = useState(0.33);
  const [garisPotong, setGarisPotong] = useState(true);
  const [sedang, setSedang] = useState(false);

  const kertas = KERTAS.find((k) => k.id === kertasId) ?? KERTAS[0];
  const daftar = useMemo(() => uraiBarisKode(teks), [teks]);

  /* Ukuran sel mengikuti jenis kode: QR kotak, barcode bar + keterangan. */
  const selTinggi = mode === 'qr' ? ukuranQr : 16;
  const selLebar = mode === 'qr' ? ukuranQr : lebarSelBarcode;

  const grid = useMemo(
    () =>
      hitungGridKode({
        kertasLebar: kertas.widthMm,
        kertasTinggi: kertas.heightMm,
        selLebar,
        selTinggi,
        jarak: 4,
        marginMin: 8,
      }),
    [kertas, selLebar, selTinggi],
  );

  /* Kode pertama untuk pratinjau + peringatan. */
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
    if (mode === 'qr') {
      return qrPertama ? peringatanQr(qrPertama.mm) : null;
    }
    return peringatanBarcode(lebarModul);
  }, [mode, qrPertama, lebarModul]);

  const gagalBarcode = useMemo(
    () => (mode === 'barcode' ? daftar.filter((d) => !bisaCode128(d)) : []),
    [mode, daftar],
  );

  const pathPratinjau = useMemo(() => {
    if (mode === 'qr' && qrPertama) {
      return qrKePathSvg(qrPertama.qr, { x: 0, y: 0, modulMm: qrPertama.mm });
    }
    if (mode === 'barcode' && bcPertama) {
      return barcodeKePathSvg(bcPertama.h, { x: 0, y: 0, lebarModulMm: lebarModul, tinggiMm: 12 });
    }
    return '';
  }, [mode, qrPertama, bcPertama, lebarModul]);

  const lembarTotal = jumlahLembarKode(daftar.length, grid.perLembar);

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
      const tataLetak = keTataLetakKode(grid);
      const berkas: Record<string, string> = {};
      const gagal: string[] = [];
      let kepanjangan = 0;

      if (mode === 'qr') {
        const data: DataQr[] = daftar.map((isi) => ({ isi }));
        for (let h = 0; h < lembarTotal; h++) {
          const hasil = buatLembarQr(
            { tataLetak, ukuranMm: ukuranQr, halaman: h, koreksi, jarakMm: grid.jarak, garisPotong },
            data,
          );
          berkas[`qr-lembar-${h + 1}-dari-${lembarTotal}.svg`] = hasil.svg;
          for (const g of hasil.gagal) gagal.push(g.isi);
        }
      } else {
        const data: DataBarcode[] = daftar.map((isi) => ({ isi }));
        const tinggiBarMm = 12;
        for (let h = 0; h < lembarTotal; h++) {
          const hasil = buatLembarBarcode(
            {
              tataLetak,
              lebarSelMm: lebarSelBarcode,
              lebarModulMm: lebarModul,
              tinggiBarMm,
              tinggiTeksMm: selTinggi - tinggiBarMm,
              halaman: h,
              jarakMm: grid.jarak,
              garisPotong,
            },
            data,
          );
          berkas[`barcode-lembar-${h + 1}-dari-${lembarTotal}.svg`] = hasil.svg;
          for (const g of hasil.gagal) gagal.push(g.isi);
          kepanjangan += hasil.kepanjangan.length;
        }
      }

      const nama = `${mode}-${daftar.length}-item`;
      if (lembarTotal === 1) {
        unduhBlob(new Blob([Object.values(berkas)[0]], { type: 'image/svg+xml' }), `${nama}.svg`);
      } else {
        unduhBlob(zipTeks(berkas), `${nama}-${lembarTotal}-lembar.zip`);
      }

      if (gagal.length > 0) {
        showToast(`Selesai, tetapi ${gagal.length} baris dilewati karena tidak bisa dikodekan.`, 'error');
      } else if (kepanjangan > 0) {
        showToast(`Selesai. ${kepanjangan} barcode lebih lebar dari sel — periksa garis potong.`, 'success');
      } else {
        showToast(`Selesai: ${daftar.length} kode, ${lembarTotal} lembar.`, 'success');
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Ekspor gagal.', 'error');
    } finally {
      setSedang(false);
    }
  };

  return (
    <AdminShell active="qr" title="Alat QR & Barcode">
      <div className="space-y-4">
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--v2-text-muted)]">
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
                ? ' border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                : ' border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]')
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
                ? ' border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                : ' border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]')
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
            className="comfort-target w-full rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 font-mono text-xs text-[var(--v2-text-base)]"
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
              <FormField id="kode-ukuran-bc" label="Lebar sel barcode">
                <Select
                  id="kode-ukuran-bc"
                  value={lebarSelBarcode}
                  onChange={(e) => setLebarSelBarcode(Number(e.target.value))}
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

        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--v2-text-muted)]">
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
            className="flex max-w-2xl items-start gap-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3 text-xs leading-relaxed text-[var(--v2-text-base)]"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{peringatan}</span>
          </p>
        )}

        {gagalBarcode.length > 0 && (
          <p
            role="status"
            className="max-w-2xl rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3 text-xs text-[var(--v2-text-base)]"
          >
            {gagalBarcode.length} baris tidak bisa dikodekan Code 128 (hanya ASCII 32–126 yang didukung):
            {' '}
            <code className="font-mono">{gagalBarcode.slice(0, 3).join(', ')}</code>
          </p>
        )}

        <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-4">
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
            <p className="mt-2 text-xs text-[var(--v2-text-muted)]">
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
          <span className="text-xs text-[var(--v2-text-muted)]">
            {grid.muat
              ? `${grid.kolom} × ${grid.baris} = ${grid.perLembar} kode per lembar · ${lembarTotal} lembar`
              : 'Ukuran sel lebih besar dari kertas.'}
          </span>
        </div>
      </div>
    </AdminShell>
  );
}
