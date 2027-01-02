import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from './d2-icons';
import { api } from '../../lib/api';
import type { Order, ProofStatus, QcStatus, QcWasteUnit } from '../../lib/types';
import { productionProgress } from '../../lib/production';
import {
  QC_NOTE_MAX,
  QC_STATUS_META,
  QC_WASTE_NOTE_MAX,
  QC_WASTE_UNITS,
  normalizeQcRecord,
  qcWasteLabel,
} from '../../lib/qc';
import { tanggalJam } from '../../lib/format';
import { REWORK_STATUS_LABEL, reworkTerbuka } from '../../lib/rework';
import { Button } from './Button';
import { FormField, Input, Select, Textarea } from './Input';
import { useToast } from './Toast';

interface QcPanelProps {
  order: Order;
  latestProofStatus?: ProofStatus;
  onOrderChange: (order: Order) => void;
}

type ReadinessTone = 'ok' | 'warn' | 'muted';

function ReadinessIcon({ tone }: { tone: ReadinessTone }) {
  if (tone === 'ok') {
    return <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-success-fg)]" />;
  }
  if (tone === 'warn') {
    return <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-warning-fg)]" />;
  }
  return <Circle aria-hidden="true" className="size-3.5 shrink-0 text-[var(--v2-text-muted)]" />;
}

export function QcPanel({ order, latestProofStatus, onOrderChange }: QcPanelProps) {
  const { showToast } = useToast();
  const savedQc = normalizeQcRecord(order.qc);
  const [status, setStatus] = useState<QcStatus>(savedQc.status);
  const [note, setNote] = useState(savedQc.note);
  const [wasteQty, setWasteQty] = useState(
    savedQc.waste_qty !== null ? String(savedQc.waste_qty) : '',
  );
  const [wasteUnit, setWasteUnit] = useState<QcWasteUnit | ''>(savedQc.waste_unit);
  const [wasteNote, setWasteNote] = useState(savedQc.waste_note);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const next = normalizeQcRecord(order.qc);
    setStatus(next.status);
    setNote(next.note);
    setWasteQty(next.waste_qty !== null ? String(next.waste_qty) : '');
    setWasteUnit(next.waste_unit);
    setWasteNote(next.waste_note);
    setError('');
  }, [order.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const progress = useMemo(
    () => productionProgress(order.production_tasks),
    [order.production_tasks],
  );
  const wasteQtyValue = wasteQty.trim() === '' ? null : Number(wasteQty);
  const effectiveWasteQty = wasteQtyValue !== null && wasteQtyValue > 0 ? wasteQtyValue : null;
  const effectiveWasteUnit = effectiveWasteQty === null ? '' : wasteUnit;
  const qcOk = status === 'lolos' || status === 'tidak_wajib';
  const locked = order.status === 'selesai' || order.status === 'batal';
  const daftarRework = savedQc.rework_tasks ?? [];
  const reworkAktif = reworkTerbuka(daftarRework).length;
  const dirty =
    status !== savedQc.status ||
    note !== savedQc.note ||
    effectiveWasteQty !== savedQc.waste_qty ||
    effectiveWasteUnit !== savedQc.waste_unit ||
    wasteNote !== savedQc.waste_note;

  const proofTone: ReadinessTone =
    latestProofStatus === 'disetujui'
      ? 'ok'
      : latestProofStatus
        ? 'warn'
        : order.category === 'design'
          ? 'warn'
          : 'muted';
  const proofValue =
    latestProofStatus === 'disetujui'
      ? 'Disetujui'
      : latestProofStatus === 'menunggu'
        ? 'Menunggu'
        : latestProofStatus === 'revisi'
          ? 'Revisi'
          : order.category === 'design'
            ? 'Belum ada'
            : 'Tidak perlu';

  const handleSave = async () => {
    if (saving || locked) return;
    setError('');
    if (status === 'rework' && note.trim().length < 3) {
      setError('Tulis alasan rework minimal 3 karakter.');
      return;
    }
    if (wasteQtyValue !== null && (!Number.isFinite(wasteQtyValue) || wasteQtyValue < 0)) {
      setError('Jumlah waste harus angka nol atau lebih.');
      return;
    }
    if (wasteQtyValue !== null && wasteQtyValue > 0 && !wasteUnit) {
      setError('Pilih satuan waste.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminUpdateOrderQc(order.code, {
        qc: {
          status,
          note,
          waste_qty: effectiveWasteQty,
          waste_unit: effectiveWasteUnit,
          waste_note: wasteNote,
        },
      });
      const next = normalizeQcRecord(res.order.qc);
      setStatus(next.status);
      setNote(next.note);
      setWasteQty(next.waste_qty !== null ? String(next.waste_qty) : '');
      setWasteUnit(next.waste_unit);
      setWasteNote(next.waste_note);
      onOrderChange(res.order);
      showToast(
        next.status === 'lolos'
          ? 'QC lolos. Pesanan siap ditutup.'
          : next.status === 'rework'
            ? 'Rework dicatat. Perbaiki lalu lakukan QC ulang.'
            : 'Catatan QC disimpan.',
        next.status === 'rework' ? 'info' : 'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan catatan QC.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="qc-title"
      className="space-y-3.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]">
            <ShieldCheck aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id="qc-title" className="text-sm font-semibold text-[var(--v2-text-base)]">
              Quality control
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-faint)]">
              Gerbang akhir sebelum pesanan ditutup. Catat hasil cek dan waste aktual.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold ${QC_STATUS_META[savedQc.status].bgClass} ${QC_STATUS_META[savedQc.status].textClass} ${QC_STATUS_META[savedQc.status].borderClass}`}
        >
          {QC_STATUS_META[savedQc.status].label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2.5 text-[11px]">
        <span className="flex min-w-0 items-center gap-1.5">
          <ReadinessIcon tone={proofTone} />
          <span className="truncate text-[var(--v2-text-muted)]">Proof</span>
          <span className="ml-auto truncate font-medium">{proofValue}</span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <ReadinessIcon tone={order.paid ? 'ok' : 'warn'} />
          <span className="truncate text-[var(--v2-text-muted)]">Bayar</span>
          <span className="ml-auto truncate font-medium">{order.paid ? 'Lunas' : 'Belum'}</span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <ReadinessIcon tone={progress.complete ? 'ok' : 'warn'} />
          <span className="truncate text-[var(--v2-text-muted)]">Checklist</span>
          <span className="ml-auto truncate font-medium">
            {progress.total === 0 ? 'Kosong' : `${progress.done}/${progress.total}`}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <ReadinessIcon tone={qcOk ? 'ok' : 'warn'} />
          <span className="truncate text-[var(--v2-text-muted)]">QC</span>
          <span className="ml-auto truncate font-medium">{QC_STATUS_META[status].short}</span>
        </span>
      </div>

      {savedQc.status === 'tidak_wajib' && (
        <p className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
          Pesanan lama ini tidak memiliki gerbang QC. Pilih <strong>Lolos</strong> atau{' '}
          <strong>Rework</strong> untuk mengaktifkan pencatatan QC.
        </p>
      )}

      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Hasil QC">
        {(
          [
            { value: 'belum' as const, label: 'Belum', icon: Circle },
            { value: 'lolos' as const, label: 'Lolos', icon: CheckCircle2 },
            { value: 'rework' as const, label: 'Rework', icon: RotateCcw },
          ]
        ).map((option) => {
          const active = status === option.value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              disabled={locked}
              onClick={() => {
                setStatus(option.value);
                setError('');
              }}
              className={`comfort-target inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[4px] border px-2 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? `${QC_STATUS_META[option.value].bgClass} ${QC_STATUS_META[option.value].textClass} ${QC_STATUS_META[option.value].borderClass}`
                  : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:bg-[var(--v2-sidebar-hover)]'
              }`}
            >
              <Icon aria-hidden="true" className="size-3.5" />
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
        <FormField
          id={`qc-note-${order.code}`}
          label="Catatan pemeriksaan"
          hint={status === 'rework' ? 'Wajib: apa yang perlu diperbaiki.' : 'Opsional, mis. warna, potong, finishing.'}
        >
          <Textarea
            id={`qc-note-${order.code}`}
            value={note}
            rows={2}
            maxLength={QC_NOTE_MAX}
            disabled={locked}
            placeholder="Hasil cek akhir…"
            onChange={(event) => setNote(event.target.value)}
            className="min-h-20 text-xs"
            hasError={Boolean(error && status === 'rework' && note.trim().length < 3)}
          />
        </FormField>
        <div className="space-y-2.5">
          <FormField id={`qc-waste-${order.code}`} label="Waste aktual" hint="Bahan terbuang.">
            <div className="flex items-center gap-1.5">
              <Input
                id={`qc-waste-${order.code}`}
                value={wasteQty}
                inputMode="decimal"
                autoComplete="off"
                disabled={locked}
                placeholder="0"
                onChange={(event) => setWasteQty(event.target.value.replace(/[^0-9.,]/g, '').replace(',', '.'))}
                className="h-10 min-w-0 flex-1 px-2 text-right font-mono text-xs"
                aria-label="Jumlah waste"
              />
              <Select
                value={wasteUnit}
                disabled={locked}
                onChange={(event) => setWasteUnit(event.target.value as QcWasteUnit | '')}
                size="sm"
                aria-label="Satuan waste"
                className="w-[84px]"
              >
                <option value="">Satuan</option>
                {QC_WASTE_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {qcWasteLabel(unit)}
                  </option>
                ))}
              </Select>
            </div>
          </FormField>
          {wasteQtyValue !== null && wasteQtyValue > 0 && (
            <Input
              value={wasteNote}
              maxLength={QC_WASTE_NOTE_MAX}
              disabled={locked}
              placeholder="Sumber waste (opsional)"
              onChange={(event) => setWasteNote(event.target.value)}
              className="h-10 text-xs"
              aria-label="Catatan waste"
            />
          )}
        </div>
      </div>

      {daftarRework.length > 0 && (
        <div className="space-y-2 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold">
              <RotateCcw aria-hidden="true" className="size-3.5 text-[var(--v2-danger-fg)]" />
              Tugas rework
            </p>
            <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
              {reworkAktif} terbuka · {daftarRework.length} total
            </span>
          </div>
          <ul className="space-y-1.5">
            {daftarRework
              .slice()
              .reverse()
              .map((tugas, index) => {
                const nomor = daftarRework.length - index;
                const aktif = tugas.status === 'open' || tugas.status === 'in_progress';
                return (
                  <li
                    key={tugas.id}
                    className="rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 py-2 text-[11px] leading-relaxed"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--v2-text-muted)]">
                        Rework #{nomor}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          aktif
                            ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                            : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]'
                        }`}
                      >
                        {REWORK_STATUS_LABEL[tugas.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-[var(--v2-text-base)]">{tugas.alasan}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--v2-text-muted)]">
                      Dibuat {tanggalJam(tugas.createdAt)} · {tugas.riwayat.length} riwayat
                      {tugas.status === 'done' && tugas.updatedAt !== tugas.createdAt
                        ? ` · ditutup ${tanggalJam(tugas.updatedAt)}`
                        : ''}
                    </p>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">
          {error}
        </p>
      )}

      {locked && (
        <p className="rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-fg)]/[0.06] px-3 py-2 text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
          {order.status === 'selesai'
            ? 'Pesanan sudah selesai. Buka status ke Dikerjakan dulu bila perlu QC ulang.'
            : 'Pesanan dibatalkan; catatan QC tidak dapat diubah.'}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--v2-text-muted)]">
          {savedQc.checked_at ? `Terakhir dicek ${tanggalJam(savedQc.checked_at)}` : 'Belum pernah dicek'}
          {savedQc.rework_count > 0 && ` · ${savedQc.rework_count}× rework`}
        </p>
        <Button
          type="button"
          size="sm"
          variant="primary"
          loading={saving}
          disabled={!dirty || locked}
          onClick={() => void handleSave()}
        >
          {!saving && <ShieldCheck aria-hidden="true" className="size-3.5" />}
          Simpan QC
        </Button>
      </div>
      {saving && (
        <p className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--v2-text-muted)]" role="status">
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />
          Menyimpan hasil QC…
        </p>
      )}
    </section>
  );
}
