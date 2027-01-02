/**
 * Batch Generator Studio (`plugjrsy` ready):
 * 1. Roster Jersey: nama punggung (napung), nomor punggung (nopung), ukuran,
 *    catatan toleransi susut press ±2 cm, cek nomor duplikat, ekspor CSV.
 * 2. Roster ID Card / Stiker Nama: impor CSV/Excel menggunakan parser repo yang
 *    sudah ada (`src/lib/sticker/impor-nama.ts`), mapping kolom, ekspor CSV.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCopy,
  Download,
  Plus,
  Trash2,
  Upload,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { getAdminToken } from '../../lib/api';
import { copyFailureMessage, copyText } from '../../lib/clipboard';
import { bacaCsv, bacaXlsx } from '../../lib/sticker/impor-nama';
import {
  JERSEY_PRESS_SHRINKAGE_CM,
  JERSEY_SIZE_CHART,
  buildJerseyOrderSummary,
  evaluateJerseyBatch,
  jerseyBatchToCsv,
  mapTableToJerseyRows,
  summarizeJerseySizes,
  type JerseyBatchRow,
} from '../../lib/jersey-batch';

function downloadText(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function AdminBatchGeneratorPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'jersey' | 'roster'>('jersey');
  const [teamName, setTeamName] = useState('');
  const [rows, setRows] = useState<JerseyBatchRow[]>([
    { id: 'jrs-1', name: 'ANDI', number: '10', size: 'L', notes: '' },
    { id: 'jrs-2', name: 'BUDI', number: '7', size: 'XL', notes: '' },
  ]);
  const [waPasteOpen, setWaPasteOpen] = useState(false);
  const [waPasteText, setWaPasteText] = useState('');
  const [waParsing, setWaParsing] = useState(false);
  const jerseyFileRef = useRef<HTMLInputElement>(null);

  const handleParseWaRoster = async () => {
    const token = getAdminToken();
    if (!token) {
      showToast('Masuk sebagai admin dulu untuk mengekstrak roster dari teks WA.', 'info');
      return;
    }
    if (!waPasteText.trim()) {
      showToast('Tempel daftar nama jersey dari WhatsApp terlebih dahulu.', 'error');
      return;
    }
    setWaParsing(true);
    try {
      const res = await fetch('/api/integrations/ocr/parse-text', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: waPasteText }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        needsReviewCount?: number;
        entries?: Array<{ name: string; number: string; size: string; needsReview: boolean; reason?: string }>;
      };
      if (!res.ok || !json.entries || json.entries.length === 0) {
        showToast(json.error || 'Tidak ada baris jersey yang terbaca.', 'error');
        return;
      }
      const nextRows: JerseyBatchRow[] = json.entries.map((entry, idx) => ({
        id: `wa-${Date.now()}-${idx}`,
        name: entry.name.toUpperCase(),
        number: entry.number,
        size: (['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'].includes(entry.size)
          ? entry.size
          : 'L') as JerseyBatchRow['size'],
        notes: entry.needsReview ? `PERLU REVIEW: ${entry.reason || 'cek ulang'}` : '',
      }));
      setRows(nextRows);
      setWaPasteOpen(false);
      setWaPasteText('');
      showToast(
        `${nextRows.length} baris masuk draft (${json.needsReviewCount ?? 0} wajib cek manual sebelum cetak).`,
        (json.needsReviewCount ?? 0) > 0 ? 'info' : 'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengekstrak teks roster.', 'error');
    } finally {
      setWaParsing(false);
    }
  };

  // Tab 2: ID Card / Stiker Nama CSV/Excel roster mapping
  const [rawTable, setRawTable] = useState<string[][]>([]);
  const [nameCol, setNameCol] = useState(0);
  const [roleCol, setRoleCol] = useState(1);
  const [codeCol, setCodeCol] = useState(2);
  const [noteCol, setNoteCol] = useState(3);
  const rosterFileRef = useRef<HTMLInputElement>(null);

  const evaluated = useMemo(() => evaluateJerseyBatch(rows), [rows]);
  const sizeSummary = useMemo(() => summarizeJerseySizes(rows), [rows]);
  const warningCount = useMemo(
    () => evaluated.reduce((sum, row) => sum + row.warnings.length, 0),
    [evaluated],
  );

  const updateRow = (id: string, patch: Partial<JerseyBatchRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { id: `jrs-${Date.now()}`, name: '', number: '', size: 'L', notes: '' },
    ]);
  };

  const handleImportJersey = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      let table: unknown[][];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        table = await bacaXlsx(await file.arrayBuffer());
      } else {
        table = bacaCsv(await file.text());
      }
      const mapped = mapTableToJerseyRows(table);
      if (mapped.length === 0) {
        showToast('Tidak ada baris jersey yang terbaca dari berkas.', 'error');
        return;
      }
      setRows(mapped);
      showToast(`${mapped.length} baris roster jersey berhasil diimpor.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca berkas roster jersey.', 'error');
    }
  };

  const handleCopySummary = async () => {
    const res = await copyText(buildJerseyOrderSummary(rows, teamName));
    if (res.ok) showToast('Ringkasan batch jersey disalin untuk SPK.', 'success');
    else showToast(copyFailureMessage('Ringkasan jersey', res), 'error');
  };

  const handleImportRoster = async (file: File) => {
    try {
      const lower = file.name.toLowerCase();
      let table: unknown[][];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        table = await bacaXlsx(await file.arrayBuffer());
      } else {
        table = bacaCsv(await file.text());
      }
      const stringRows = table.map((r) => r.map((c) => String(c ?? '').trim()));
      if (stringRows.length === 0) {
        showToast('Berkas roster kosong.', 'error');
        return;
      }
      setRawTable(stringRows);
      setNameCol(0);
      setRoleCol(Math.min(1, (stringRows[0]?.length ?? 1) - 1));
      setCodeCol(Math.min(2, (stringRows[0]?.length ?? 1) - 1));
      setNoteCol(Math.min(3, (stringRows[0]?.length ?? 1) - 1));
      showToast(`${Math.max(0, stringRows.length - 1)} baris roster terbaca.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membaca berkas CSV/Excel.', 'error');
    }
  };

  const rosterHeaders = rawTable[0] ?? [];
  const rosterData = rawTable.slice(1).filter((r) => r.some(Boolean));

  const exportRosterCsv = () => {
    const header = ['No', 'Nama', 'Jabatan/Kelas', 'ID/NIS/NIP', 'Catatan'];
    const lines = rosterData.map((row, idx) =>
      [
        String(idx + 1),
        row[nameCol] ?? '',
        row[roleCol] ?? '',
        row[codeCol] ?? '',
        row[noteCol] ?? '',
      ]
        .map(escapeCsv)
        .join(','),
    );
    downloadText('roster-idcard-stiker.csv', `\uFEFF${[header.join(','), ...lines].join('\r\n')}`);
  };

  return (
    <AdminShell active="batch" title="Batch Jersey & Roster">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-1 border-b-[0.5px] border-[var(--v2-border-muted)] pb-3">
          <button
            type="button"
            onClick={() => setTab('jersey')}
            className={`min-h-10 rounded-[4px] border-[0.5px] px-3.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'jersey'
                ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
            }`}
          >
            Jersey (plugjrsy ±{JERSEY_PRESS_SHRINKAGE_CM} cm)
          </button>
          <button
            type="button"
            onClick={() => setTab('roster')}
            className={`min-h-10 rounded-[4px] border-[0.5px] px-3.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'roster'
                ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
            }`}
          >
            ID Card / Stiker (CSV &amp; Excel)
          </button>
        </div>

        {tab === 'jersey' ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Nama tim / komunitas (opsional)"
                className="max-w-xs"
                aria-label="Nama tim jersey"
              />
              <input
                ref={jerseyFileRef}
                type="file"
                accept=".csv,.tsv,.txt,.xlsx,.xls"
                aria-label="Pilih berkas CSV atau Excel jersey"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportJersey(file);
                  e.target.value = '';
                }}
              />
              <Button size="sm" variant="secondary" onClick={() => jerseyFileRef.current?.click()}>
                <Upload aria-hidden="true" className="size-3.5" />
                Impor CSV/Excel
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setWaPasteOpen((v) => !v)}>
                Tempel Teks WA
              </Button>
              <Button size="sm" variant="secondary" onClick={addRow}>
                <Plus aria-hidden="true" className="size-3.5" />
                Tambah baris
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleCopySummary()}>
                <ClipboardCopy aria-hidden="true" className="size-3.5" />
                Salin ke SPK
              </Button>
              <Button
                size="sm"
                onClick={() => downloadText('batch-jersey-plugjrsy.csv', jerseyBatchToCsv(rows))}
              >
                <Download aria-hidden="true" className="size-3.5" />
                Unduh CSV
              </Button>
            </div>

            {waPasteOpen && (
              <div className="oc-card space-y-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[var(--v2-text-base)]">
                    Ekstrak Teks WA → Draft Roster (Wajib Review Operator)
                  </p>
                  <span className="oc-tag text-[var(--v2-warning-fg)]">pra-cetak</span>
                </div>
                <textarea
                  rows={4}
                  value={waPasteText}
                  onChange={(e) => setWaPasteText(e.target.value)}
                  placeholder={'Contoh:\n1. BUDI SANTOSO #10 L\n2. Andi 7 XL\nRaka - 99 - XXL'}
                  className="w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-2.5 font-mono text-xs text-[var(--v2-text-base)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-[var(--v2-text-faint)]">
                    Baris ambigu otomatis diberi catatan review. Hasil OCR/parser tidak boleh langsung dicetak tanpa cek manual.
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setWaPasteOpen(false)}>
                      Batal
                    </Button>
                    <Button size="sm" onClick={() => void handleParseWaRoster()} disabled={waParsing}>
                      {waParsing ? 'Mengekstrak…' : 'Muat ke Draft Roster'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--v2-text-muted)]">
              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 py-0.5 font-mono text-[11px] tabular-nums">
                Total: {rows.length} pcs
              </span>
              {sizeSummary.map((entry) => (
                <span key={entry.size} className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2 py-0.5 font-mono text-[11px] tabular-nums">
                  {entry.size}: {entry.count}
                </span>
              ))}
              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--v2-warning-fg)]">
                Toleransi susut press ±{JERSEY_PRESS_SHRINKAGE_CM} cm
              </span>
              {warningCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--v2-danger-fg)]">
                  <AlertTriangle aria-hidden="true" className="size-3" />
                  {warningCount} peringatan
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-[var(--v2-border-base)]">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead className="border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Napung</th>
                    <th className="px-3 py-2">Nopung</th>
                    <th className="px-3 py-2">Ukuran</th>
                    <th className="px-3 py-2">Ukuran Press (+2 cm)</th>
                    <th className="px-3 py-2">Catatan</th>
                    <th className="px-3 py-2">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--v2-border-base)]">
                  {evaluated.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="px-3 py-2 font-mono text-[var(--v2-text-muted)]">{idx + 1}</td>
                      <td className="px-3 py-2">
                        <Input
                          value={row.name}
                          onChange={(e) => updateRow(row.id, { name: e.target.value })}
                          placeholder="NAMA PUNGGUNG"
                          aria-label={`Nama punggung baris ${idx + 1}`}
                        />
                        {row.warnings.length > 0 && (
                          <p className="mt-1 text-[10px] text-[var(--v2-danger-fg)]">{row.warnings.join(' · ')}</p>
                        )}
                      </td>
                      <td className="px-3 py-2 w-24">
                        <Input
                          value={row.number}
                          onChange={(e) => updateRow(row.id, { number: e.target.value })}
                          placeholder="10"
                          aria-label={`Nomor punggung baris ${idx + 1}`}
                        />
                      </td>
                      <td className="px-3 py-2 w-28">
                        <Select
                          value={row.normalizedSize}
                          onChange={(e) => updateRow(row.id, { size: e.target.value })}
                          aria-label={`Ukuran baris ${idx + 1}`}
                        >
                          {JERSEY_SIZE_CHART.map((spec) => (
                            <option key={spec.code} value={spec.code}>
                              {spec.label}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[var(--v2-text-muted)]">
                        {row.adjustedPressSize}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          value={row.notes}
                          onChange={(e) => updateRow(row.id, { notes: e.target.value })}
                          placeholder="Lengan panjang / kapten..."
                          aria-label={`Catatan baris ${idx + 1}`}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                          aria-label={`Hapus baris ${idx + 1}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-[var(--v2-text-muted)] hover:text-[var(--v2-danger-fg)] cursor-pointer"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={rosterFileRef}
                type="file"
                accept=".csv,.tsv,.txt,.xlsx,.xls"
                aria-label="Pilih berkas CSV atau Excel roster"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportRoster(file);
                  e.target.value = '';
                }}
              />
              <Button size="sm" variant="secondary" onClick={() => rosterFileRef.current?.click()}>
                <Upload aria-hidden="true" className="size-3.5" />
                Impor Roster CSV/Excel
              </Button>
              <Button size="sm" disabled={rosterData.length === 0} onClick={exportRosterCsv}>
                <Download aria-hidden="true" className="size-3.5" />
                Unduh Roster Siap Produksi
              </Button>
            </div>

            {rosterHeaders.length > 0 ? (
              <>
                <div className="grid gap-3 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 sm:grid-cols-4">
                  {[
                    { label: 'Kolom Nama', value: nameCol, set: setNameCol },
                    { label: 'Kolom Jabatan/Kelas', value: roleCol, set: setRoleCol },
                    { label: 'Kolom ID/NIS/NIP', value: codeCol, set: setCodeCol },
                    { label: 'Kolom Catatan', value: noteCol, set: setNoteCol },
                  ].map((map) => (
                    <label key={map.label} className="space-y-1 text-xs">
                      <span className="font-medium text-[var(--v2-text-muted)]">{map.label}</span>
                      <Select value={String(map.value)} onChange={(e) => map.set(Number(e.target.value))}>
                        {rosterHeaders.map((header, idx) => (
                          <option key={`${header}-${idx}`} value={idx}>
                            {header || `Kolom ${idx + 1}`}
                          </option>
                        ))}
                      </Select>
                    </label>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-lg border border-[var(--v2-border-base)]">
                  <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                    <thead className="border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] font-mono text-[10px] uppercase text-[var(--v2-text-muted)]">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">Jabatan / Kelas</th>
                        <th className="px-3 py-2">ID / NIS / NIP</th>
                        <th className="px-3 py-2">Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--v2-border-base)]">
                      {rosterData.slice(0, 50).map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-mono text-[var(--v2-text-muted)]">{idx + 1}</td>
                          <td className="px-3 py-2 font-medium">{row[nameCol] ?? ''}</td>
                          <td className="px-3 py-2">{row[roleCol] ?? ''}</td>
                          <td className="px-3 py-2 font-mono">{row[codeCol] ?? ''}</td>
                          <td className="px-3 py-2">{row[noteCol] ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-[var(--v2-text-muted)]">
                  Menampilkan {Math.min(50, rosterData.length)} dari {rosterData.length} baris. File unduhan berisi seluruh baris siap cetak ID Card / Stiker Nama.
                </p>
              </>
            ) : (
              <p className="rounded-lg border border-dashed border-[var(--v2-border-base)] p-6 text-center text-sm text-[var(--v2-text-muted)]">
                Unggah berkas CSV atau Excel berisi roster siswa/karyawan untuk memetakan kolom secara otomatis tanpa ketik ulang.
              </p>
            )}
          </section>
        )}
      </div>
    </AdminShell>
  );
}
