import { useCallback, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Table2, Upload } from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import {
  MAKS_BARIS,
  MAKS_KOLOM,
  type Tabel,
} from '../../lib/konversi/ke-tabel';
import { bacaBerkasData, keCsv, namaDasar } from '../../lib/konversi/berkas';

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; tabel: Tabel; nama: string };

function unduhBlob(nama: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminDataConvertPage() {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const muat = useCallback(async (berkas: File) => {
    setStatus({ kind: 'loading' });
    try {
      const tabel = await bacaBerkasData(berkas);
      setStatus({ kind: 'ready', tabel, nama: berkas.name });
      showToast(`Terbaca: ${tabel.baris.length} baris data (${tabel.jenis.toUpperCase()}).`, 'success');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Berkas tidak bisa dibaca.';
      setStatus({ kind: 'error', message });
      showToast(message, 'error');
    }
  }, [showToast]);

  const onFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void muat(f);
  }, [muat]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) void muat(f);
  }, [muat]);

  const unduhXlsx = useCallback(async () => {
    if (status.kind !== 'ready') return;
    try {
      const XLSX = await import('xlsx');
      const aoa = status.tabel.header.length
        ? [status.tabel.header, ...status.tabel.baris]
        : status.tabel.baris;
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Data');
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
      unduhBlob(`${namaDasar(status.nama)}.xlsx`, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      showToast('Excel (.xlsx) diunduh.', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal membuat Excel.', 'error');
    }
  }, [status, showToast]);

  const unduhCsv = useCallback(() => {
    if (status.kind !== 'ready') return;
    unduhBlob(`${namaDasar(status.nama)}.csv`, new Blob([keCsv(status.tabel)], { type: 'text/csv;charset=utf-8' }));
    showToast('CSV diunduh.', 'success');
  }, [status, showToast]);

  const tabel = status.kind === 'ready' ? status.tabel : null;
  const pratinjauBaris = tabel ? tabel.baris.slice(0, 30) : [];
  const pratinjauKolom = tabel ? (tabel.header.length ? tabel.header : (tabel.baris[0] ?? []).map((_, i) => `Kolom ${i + 1}`)) : [];

  return (
    <AdminShell active="data" title="Konversi Data">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--v2-text-muted)]">Studio</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">Konversi Data</p>
            <p className="mt-2 max-w-2xl text-sm text-[var(--v2-text-muted)]">
              Ubah berkas apa pun (Excel, CSV, JSON, HTML, Markdown, TSV, TXT) menjadi tabel, lalu unduh sebagai Excel atau CSV.
              Semua diproses di browser.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={unduhCsv} disabled={status.kind !== 'ready'}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Unduh CSV
            </Button>
            <Button onClick={() => void unduhXlsx()} disabled={status.kind !== 'ready'}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Unduh Excel
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <section className="oc-card p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--v2-text-base)]">
              <Upload className="h-4 w-4 text-[var(--v2-text-faint)]" aria-hidden="true" />
              Sumber berkas
            </div>
            <p className="mt-1 text-xs text-[var(--v2-text-faint)]">
              Didukung: XLSX/XLS, CSV, JSON, tabel HTML, tabel Markdown, TSV, TXT. PDF/gambar butuh OCR (belum didukung).
            </p>
            <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv,.json,.html,.htm,.md,.txt,.tsv" className="hidden" onChange={onFile} />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              className="mt-3 flex min-h-[96px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-[6px] border border-dashed border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] px-4 py-5 text-center text-sm text-[var(--v2-text-muted)] transition hover:border-[var(--v2-border-focus)] hover:text-[var(--v2-text-base)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              aria-label="Unggah berkas data. Bisa tarik dan lepas."
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>{status.kind === 'loading' ? 'Membaca…' : 'Pilih atau tarik berkas ke sini'}</span>
            </button>

            {status.kind === 'error' && (
              <p className="mt-3 rounded-[4px] border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2 text-sm text-[var(--v2-danger-fg)]" role="alert">
                {status.message}
              </p>
            )}

            {tabel && (
              <dl className="mt-4 space-y-1 text-xs text-[var(--v2-text-faint)]">
                <div><dt className="inline">Berkas </dt><dd className="inline break-all text-[var(--v2-text-base)]">{status.kind === 'ready' ? status.nama : ''}</dd></div>
                <div><dt className="inline">Format terdeteksi </dt><dd className="inline font-mono uppercase text-[var(--v2-text-base)]">{tabel.jenis}</dd></div>
                <div><dt className="inline">Baris data </dt><dd className="inline font-mono tabular-nums text-[var(--v2-text-base)]">{tabel.baris.length.toLocaleString('id-ID')}</dd></div>
                <div><dt className="inline">Kolom </dt><dd className="inline font-mono tabular-nums text-[var(--v2-text-base)]">{(tabel.header.length || tabel.baris[0]?.length || 0).toLocaleString('id-ID')}</dd></div>
              </dl>
            )}

            {tabel && tabel.catatan.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-[var(--v2-text-faint)]">
                {tabel.catatan.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            )}

            <p className="mt-4 text-[11px] tabular-nums text-[var(--v2-text-faint)]">
              Batas: {MAKS_BARIS.toLocaleString('id-ID')} baris, {MAKS_KOLOM} kolom. Data tidak dikirim ke server.
            </p>
          </section>

          <section className="oc-card p-4">
            <div className="flex items-center gap-2">
              <Table2 className="h-4 w-4 text-[var(--v2-text-faint)]" aria-hidden="true" />
              <h2 className="text-sm font-medium text-[var(--v2-text-base)]">Pratinjau tabel</h2>
              {tabel && <span className="text-xs text-[var(--v2-text-faint)]">(30 baris pertama)</span>}
            </div>

            {!tabel ? (
              <div className="mt-4 flex min-h-[220px] items-center justify-center rounded-[6px] border border-dashed border-[var(--v2-border-base)] text-sm text-[var(--v2-text-faint)]">
                Belum ada data. Unggah berkas untuk melihat tabel.
              </div>
            ) : (
              <div className="oc-chat-scrollbar mt-4 overflow-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)]">
                <table className="min-w-full border-collapse text-left text-xs">
                  {pratinjauKolom.length > 0 && (
                    <thead className="bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
                      <tr>
                        {pratinjauKolom.map((h, i) => (
                          <th key={i} className="border-b border-[var(--v2-border-base)] px-3 py-2 font-medium whitespace-nowrap">{h || `Kolom ${i + 1}`}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {(tabel.header.length ? pratinjauBaris : pratinjauBaris.slice(1)).map((row, ri) => (
                      <tr key={ri} className="odd:bg-transparent even:bg-[var(--v2-bg-base)]/40">
                        {pratinjauKolom.map((_, ci) => (
                          <td key={ci} className="border-b border-[var(--v2-border-base)] px-3 py-2 text-[var(--v2-text-muted)] whitespace-nowrap max-w-[240px] truncate">{row[ci] ?? ''}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </AdminShell>
  );
}

export default AdminDataConvertPage;
