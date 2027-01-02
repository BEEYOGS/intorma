import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from '../../../components/ui/d2-icons';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Input';
import type { ParsedSheetResult } from '../../../lib/sticker/impor-nama';
import type { ComputedGridLayout } from '../../../lib/sticker/tipe';
import { KartuBagian } from './komponen';

export interface StatistikStiker {
  singleLine: number;
  twoLines: number;
  warnings: number;
}

interface Props {
  parsedSheet: ParsedSheetResult | null;
  totalStickers: number;
  totalPages: number;
  grid: ComputedGridLayout;
  stats: StatistikStiker;
  uploadError: string | null;
  sedangBaca: boolean;
  buangDuplikat: boolean;
  onBuangDuplikatChange: (nilai: boolean) => void;
  onFileUpload: (berkas: File) => void;
  onColumnChange: (kolom: number) => void;
  onLoadSample: () => void;
  onOpenBulk: () => void;
  onJumpToNextWarning: () => void;
  onResetData: () => void;
}

export function PanelData({
  parsedSheet,
  totalStickers,
  totalPages,
  grid,
  stats,
  uploadError,
  sedangBaca,
  buangDuplikat,
  onBuangDuplikatChange,
  onFileUpload,
  onColumnChange,
  onLoadSample,
  onOpenBulk,
  onJumpToNextWarning,
  onResetData,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [seret, setSeret] = useState(false);

  const terimaBerkas = (daftar: FileList | null) => {
    const berkas = daftar?.[0];
    if (berkas) onFileUpload(berkas);
  };

  return (
    <div className="space-y-3">
      <KartuBagian
        ikon={FileSpreadsheet}
        judul="Data nama"
        keterangan="Unggah berkas apa pun: Excel, CSV, JSON, HTML, Markdown, TSV, TXT. Data diproses di browser, tidak dikirim ke server."
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.json,.html,.htm,.md,.txt,.tsv"
          aria-label="Pilih berkas data nama stiker"
          className="sr-only"
          onChange={(e) => {
            terimaBerkas(e.target.files);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setSeret(true);
          }}
          onDragLeave={() => setSeret(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSeret(false);
            terimaBerkas(e.dataTransfer.files);
          }}
          disabled={sedangBaca}
          className={`flex min-h-11 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] disabled:cursor-wait disabled:opacity-60 cursor-pointer ${
            seret
              ? 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)]'
              : 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] hover:border-[var(--v2-border-focus)] hover:bg-[var(--v2-bg-layer-02)]'
          }`}
        >
          {sedangBaca ? (
            <Loader2 aria-hidden="true" className="size-5 animate-spin text-[var(--v2-text-accent)]" />
          ) : (
            <Upload aria-hidden="true" className="size-5 text-[var(--v2-text-muted)]" />
          )}
          <span className="text-xs font-semibold text-[var(--v2-text-base)]">
            {sedangBaca ? 'Membaca berkas…' : 'Pilih atau tarik berkas ke sini'}
          </span>
          <span className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            Format .xlsx, .xls, atau .csv
          </span>
        </button>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button
            variant="secondary"
            onClick={onOpenBulk}
            className="min-h-11 w-full text-xs"
          >
            <ClipboardList aria-hidden="true" className="size-4" />
            Ketik / Tempel Daftar
          </Button>
          <Button
            variant="secondary"
            onClick={onLoadSample}
            className="min-h-11 w-full text-xs"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            Muat Contoh Sintetis
          </Button>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-[var(--v2-text-muted)]">
          <input
            type="checkbox"
            checked={buangDuplikat}
            onChange={(e) => onBuangDuplikatChange(e.target.checked)}
            className="size-4 accent-[var(--v2-bg-accent)]"
          />
          <span>
            Buang nama kembar saat impor
            <span className="mt-0.5 block text-[11px] text-[var(--v2-text-muted)]">
              Nama yang sama persis (tanpa membedakan huruf besar/kecil) dilewati.
            </span>
          </span>
        </label>

        {uploadError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs leading-relaxed text-[var(--v2-danger-fg)]"
          >
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {parsedSheet && (
          <div className="space-y-2.5 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--v2-text-base)]">
                  {parsedSheet.fileName}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">
                  Lembar “{parsedSheet.sheetName}” · {parsedSheet.columns.length} kolom ·{' '}
                  {parsedSheet.rawRows.length} baris
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-1 text-[10px] font-medium text-[var(--v2-text-muted)]">
                <ShieldCheck aria-hidden="true" className="size-3" />
                Lokal
              </span>
            </div>

            {parsedSheet.columns.length > 1 && (
              <div>
                <label
                  htmlFor="st-kolom-data"
                  className="mb-1.5 block text-[11px] font-medium text-[var(--v2-text-muted)]"
                >
                  Kolom teks yang dipakai
                </label>
                <Select
                  id="st-kolom-data"
                  className="[&>button]:min-h-11"
                  value={String(parsedSheet.selectedColumnIndex)}
                  onChange={(e) => onColumnChange(Number(e.target.value))}
                >
                  {parsedSheet.columns.map((kolom) => (
                    <option key={kolom.index} value={String(kolom.index)}>
                      {kolom.header} ({kolom.sampleCount} baris)
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        {!parsedSheet && totalStickers > 0 && (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--v2-text-base)]">
                Daftar manual / contoh sintetis
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">
                {totalStickers} nama siap diproses di browser ini.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetData}
              aria-label="Hapus semua daftar nama"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] px-2.5 text-xs font-medium text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-danger-border)] hover:text-[var(--v2-danger-fg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] cursor-pointer"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              Hapus
            </button>
          </div>
        )}
      </KartuBagian>

      {totalStickers > 0 && (
        <KartuBagian
          ikon={CheckCircle2}
          judul="Ringkasan data"
          keterangan={`${totalStickers} stiker · ${totalPages} halaman · ${grid.cols} × ${grid.rows} = ${grid.stickersPerPage} per lembar.`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 text-[11px] text-[var(--v2-text-muted)]">
              1 Baris <strong className="text-[var(--v2-text-base)]">{stats.singleLine}</strong>
            </span>
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 text-[11px] text-[var(--v2-text-muted)]">
              2 Baris <strong className="text-[var(--v2-text-base)]">{stats.twoLines}</strong>
            </span>
            {stats.warnings > 0 ? (
              <button
                type="button"
                onClick={onJumpToNextWarning}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2.5 text-[11px] font-semibold text-[var(--v2-warning-fg)] transition-colors hover:bg-[var(--v2-warning-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] cursor-pointer"
              >
                <AlertTriangle aria-hidden="true" className="size-3.5" />
                Perlu cek: {stats.warnings}
              </button>
            ) : (
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2.5 text-[11px] font-medium text-[var(--v2-success-fg)]">
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
                Tanpa peringatan
              </span>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            Ukuran teks menyesuaikan otomatis: satu baris dulu hingga 9,5 pt, lalu pecah
            menjadi dua baris bila diperlukan. Peringatan muncul saat font turun di bawah
            9,5 pt atau teks tetap terlalu lebar.
          </p>
        </KartuBagian>
      )}
    </div>
  );
}
