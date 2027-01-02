import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  FolderOpen,
  History,
  MapPin,
  ShieldCheck,
  Sparkles,
  Truck,
} from './d2-icons';
import { api } from '../../lib/api';
import { DateTimePicker } from './DatePicker';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import type { DesignStage, FieldStatus, Order, OrderWorkflow, ProofStatus } from '../../lib/types';
import {
  DESIGN_NOTE_MAX,
  DESIGN_STAGES,
  FIELD_STATUSES,
  PREFLIGHT_NOTE_MAX,
  designStageLabel,
  emptyWorkflow,
  fieldStatusLabel,
  folderHref,
  spkText,
  workflowAlerts,
  workflowCompletionBlocker,
} from '../../lib/workflow';
import { analisisSpk, cekGerbangTahapSpk } from '../../lib/spk-intelligence';
import { SPK_STAGE_LABEL, susunItemMesinSpk } from '../../lib/spk-engine';
import { tanggalJam } from '../../lib/format';
import { Button } from './Button';
import { FormField, Input, Select, Textarea } from './Input';
import { useToast } from './Toast';

interface WorkflowPanelProps {
  order: Order;
  latestProofStatus?: ProofStatus;
  onOrderChange: (order: Order) => void;
}

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function WorkflowPanel({ order, latestProofStatus, onOrderChange }: WorkflowPanelProps) {
  const { showToast } = useToast();
  const saved = order.workflow ?? emptyWorkflow(order.code);
  const [designer, setDesigner] = useState(saved.designer);
  const [stage, setStage] = useState<DesignStage>(saved.design_stage);
  const [designNote, setDesignNote] = useState(saved.design_note);
  const [folderUrl, setFolderUrl] = useState(saved.folder_url);
  const [preflightNote, setPreflightNote] = useState(saved.preflight_note);
  const [fieldEnabled, setFieldEnabled] = useState(saved.field.enabled);
  const [fieldStatus, setFieldStatus] = useState<FieldStatus>(saved.field.status);
  const [scheduledAt, setScheduledAt] = useState(toLocalInput(saved.field.scheduled_at));
  const [crew, setCrew] = useState(saved.field.crew);
  const [address, setAddress] = useState(saved.field.address);
  const [contactName, setContactName] = useState(saved.field.contact_name);
  const [fieldNote, setFieldNote] = useState(saved.field.note);
  const [beforeUrl, setBeforeUrl] = useState(saved.field.before_url);
  const [afterUrl, setAfterUrl] = useState(saved.field.after_url);
  const [signature, setSignature] = useState(saved.field.signature);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const next = order.workflow ?? emptyWorkflow(order.code);
    setDesigner(next.designer);
    setStage(next.design_stage);
    setDesignNote(next.design_note);
    setFolderUrl(next.folder_url);
    setPreflightNote(next.preflight_note);
    setFieldEnabled(next.field.enabled);
    setFieldStatus(next.field.status);
    setScheduledAt(toLocalInput(next.field.scheduled_at));
    setCrew(next.field.crew);
    setAddress(next.field.address);
    setContactName(next.field.contact_name);
    setFieldNote(next.field.note);
    setBeforeUrl(next.field.before_url);
    setAfterUrl(next.field.after_url);
    setSignature(next.field.signature);
    setError('');
    // Sinkron ulang saat workflow diubah dari luar panel (mis. aksi cepat SPK
    // Cerdas di Studio): updated_at server berubah, draf lokal harus mengikuti.
  }, [order.code, order.workflow?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = order.status === 'selesai' || order.status === 'batal';
  const completionBlocker = workflowCompletionBlocker(saved);
  const alerts = useMemo(() => workflowAlerts([order]), [order]);
  const insight = useMemo(
    () => analisisSpk(order, { proofStatus: latestProofStatus }),
    [order, latestProofStatus],
  );
  const mesin = useMemo(
    () => susunItemMesinSpk(order, insight, latestProofStatus),
    [order, insight, latestProofStatus],
  );
  const stageGate = useMemo(
    () => cekGerbangTahapSpk(order, stage, { proofStatus: latestProofStatus }),
    [order, stage, latestProofStatus],
  );
  const riwayat = useMemo(
    () => [...(order.workflow?.history ?? [])].slice(-10).reverse(),
    [order.workflow?.history],
  );
  const folderLink = folderHref(folderUrl);
  const dirty =
    designer !== saved.designer ||
    stage !== saved.design_stage ||
    designNote !== saved.design_note ||
    folderUrl !== saved.folder_url ||
    preflightNote !== saved.preflight_note ||
    fieldEnabled !== saved.field.enabled ||
    fieldStatus !== saved.field.status ||
    scheduledAt !== toLocalInput(saved.field.scheduled_at) ||
    crew !== saved.field.crew ||
    address !== saved.field.address ||
    contactName !== saved.field.contact_name ||
    fieldNote !== saved.field.note ||
    beforeUrl !== saved.field.before_url ||
    afterUrl !== saved.field.after_url ||
    signature !== saved.field.signature;

  const save = async (patch?: Partial<OrderWorkflow>) => {
    if (saving || locked) return;
    setError('');
    if (stage === 'revisi' && designNote.trim().length < 3) {
      setError('Alasan revisi wajib diisi minimal 3 karakter.');
      return;
    }
    if (stage === 'siap' && !designer.trim()) {
      setError('Nama desainer wajib diisi sebelum verifikasi.');
      return;
    }
    if (stage === 'siap' && !folderUrl.trim()) {
      setError('Folder kerja wajib diisi sebelum verifikasi.');
      return;
    }
    setSaving(true);
    try {
      const workflow: Partial<OrderWorkflow> = {
        designer,
        design_stage: stage,
        design_note: designNote,
        folder_url: folderUrl,
        preflight_note: preflightNote,
        ...patch,
      };
      {
        workflow.field = {
          enabled: fieldEnabled,
          status: fieldStatus,
          scheduled_at: fromLocalInput(scheduledAt),
          crew,
          address,
          contact_name: contactName,
          note: fieldNote,
          before_url: beforeUrl,
          after_url: afterUrl,
          signature,
          completed_at: saved.field.completed_at,
          ...(patch?.field ?? {}),
        };
      }
      const res = await api.adminUpdateOrderDesign(order.code, { workflow });
      onOrderChange(res.order);
      showToast(
        res.order.workflow.design_stage === 'siap'
          ? 'Desain terverifikasi. SPK siap masuk produksi.'
          : 'Workflow SPK diperbarui.',
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan workflow.');
    } finally {
      setSaving(false);
    }
  };

  const copySpk = async () => {
    const result = await copyText(spkText(order));
    if (result.ok) {
      showToast('SPK disalin ke clipboard.', 'success');
    } else {
      showToast(copyFailureMessage('SPK', result) + ' Unduh SPK sebagai teks.', 'error');
    }
  };

  const downloadSpk = () => {
    const blob = new Blob([spkText(order)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${saved.spk_no}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-labelledby="workflow-title"
      className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ">
            <ShieldCheck aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id="workflow-title" className="text-sm font-semibold">
              SPK &amp; verifikasi desain
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
              Kunci desainer, folder kerja, dan pre-flight sebelum produksi.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--v2-text-muted)]">
          {saved.spk_no}
        </span>
      </div>

      <div
        className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-2"
        aria-label="Tahap SPK kanonik"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
            Tahap SPK
          </p>
          <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
            {mesin.progres}%
          </span>
        </div>
        <p className="mt-0.5 text-xs font-medium">{SPK_STAGE_LABEL[mesin.tahap]}</p>
        <div
          className="mt-1.5 h-1 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]"
          role="progressbar"
          aria-label="Progres tahap SPK"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={mesin.progres}
        >
          <div
            className="h-full rounded-[2px] bg-[var(--v2-bg-accent)]"
            style={{ width: `${mesin.progres}%` }}
          />
        </div>
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Gerbang SPK">
          {mesin.gerbang.map((gate) => (
            <li
              key={gate.kode}
              title={gate.pesan}
              className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] ${
                gate.lolos
                  ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                  : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
              }`}
            >
              {gate.lolos ? (
                <CheckCircle2 aria-hidden="true" className="size-3" />
              ) : (
                <AlertTriangle aria-hidden="true" className="size-3" />
              )}
              {gate.label}
            </li>
          ))}
        </ul>
        {mesin.blocker.length > 0 && (
          <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--v2-warning-fg)]">
            Gerbang belum lolos: {mesin.blocker[0]}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5" aria-label="Tahap desain">
        {DESIGN_STAGES.filter((entry) => entry.value !== 'tidak_wajib').map((entry) => {
          const active = stage === entry.value;
          return (
            <button
              key={entry.value}
              type="button"
              disabled={locked}
              aria-pressed={active}
              onClick={() => setStage(entry.value)}
              className={`rounded-[4px] border-[0.5px] px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                active
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]'
                  : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      {alerts.length > 0 && (
        <div className="space-y-1.5">
          {alerts.map((alert) => (
            <p
              key={`${alert.level}-${alert.message}`}
              className={`flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] leading-relaxed ${
                alert.level === 'kritis'
                  ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                  : alert.level === 'peringatan'
                    ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                    : 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] '
              }`}
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {alert.message}
            </p>
          ))}
        </div>
      )}

      {latestProofStatus && latestProofStatus !== 'disetujui' && stage === 'siap' && (
        <p className="flex items-start gap-1.5 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          Proof pelanggan belum disetujui. Verifikasi internal boleh jalan, tetapi jangan cetak massal sebelum ACC.
        </p>
      )}

      <div className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-2">
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--v2-text-base)]">
          <Sparkles aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-text-accent)]" />
          <span>
            <span className="font-medium">Saran cerdas: {insight.aksi.label}</span>
            <span className="block text-[var(--v2-text-muted)]">{insight.aksi.alasan}</span>
          </span>
        </p>
        {insight.faktor.length > 0 && (
          <p className="mt-1 pl-5 text-[10px] leading-relaxed text-[var(--v2-text-muted)]">
            Risiko {insight.risiko}/100 ({insight.tingkat}):{' '}
            {insight.faktor.slice(0, 3).map((faktor) => faktor.label).join(' · ')}
          </p>
        )}
      </div>

      {(stageGate.blockers.length > 0 || stageGate.warnings.length > 0) && (
        <div className="space-y-1.5">
          {stageGate.blockers.map((blocker) => (
            <p
              key={blocker}
              className="flex items-start gap-1.5 rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--v2-danger-fg)]"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {blocker}
            </p>
          ))}
          {stageGate.warnings.map((warning) => (
            <p
              key={warning}
              className="flex items-start gap-1.5 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--v2-warning-fg)]"
            >
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {warning}
            </p>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`wf-designer-${order.code}`} label="Desainer / PIC" hint="Nama yang bertanggung jawab atas file.">
          <Input
            id={`wf-designer-${order.code}`}
            value={designer}
            disabled={locked}
            onChange={(event) => setDesigner(event.target.value)}
            placeholder="Mis. Dinda"
            maxLength={80}
          />
        </FormField>
        <FormField id={`wf-stage-${order.code}`} label="Tahap desain" hint={designStageLabel(stage)}>
          <Select
            value={stage}
            disabled={locked}
            onValueChange={(value) => setStage(value as DesignStage)}
            options={DESIGN_STAGES.map((entry) => ({ value: entry.value, label: entry.label }))}
            className="w-full"
            aria-label="Tahap desain"
          />
        </FormField>
      </div>

      <FormField
        id={`wf-folder-${order.code}`}
        label="Folder kerja bersama"
        hint="Tempel link Drive/SharePoint atau path share jaringan."
      >
        <Input
          id={`wf-folder-${order.code}`}
          value={folderUrl}
          disabled={locked}
          onChange={(event) => setFolderUrl(event.target.value)}
          placeholder="https://drive.google.com/... atau \\server\share\order"
          maxLength={500}
        />
      </FormField>

      <div className="flex flex-wrap gap-1.5">
        {folderLink && (
          <a
            href={folderLink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 text-xs font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-bg-layer-02)]"
          >
            <ExternalLink aria-hidden="true" className="size-3.5" />
            Buka folder
          </a>
        )}
        {folderUrl && (
          <button
            type="button"
            onClick={async () => {
              // Dulu: `void navigator.clipboard?.writeText(...)` lalu SELALU
              // menampilkan "disalin" -- termasuk pada browser tanpa API itu
              // (opsional chaining menelan TypeError). Kini hasilnya diperiksa.
              const result = await copyText(folderUrl);
              if (result.ok) showToast('Path folder disalin.', 'success');
              else showToast(copyFailureMessage('path folder', result), 'error');
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
          >
            <FolderOpen aria-hidden="true" className="size-3.5" />
            Salin path
          </button>
        )}
        <button
          type="button"
          onClick={() => void copySpk()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
        >
          <ClipboardCopy aria-hidden="true" className="size-3.5" />
          Salin SPK
        </button>
        <button
          type="button"
          onClick={downloadSpk}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
        >
          <Download aria-hidden="true" className="size-3.5" />
          Unduh TXT
        </button>
      </div>

      <FormField
        id={`wf-design-note-${order.code}`}
        label="Catatan desain / revisi"
        hint={stage === 'revisi' ? 'Wajib: apa yang harus diperbaiki.' : 'Keputusan desain yang perlu dibaca produksi.'}
      >
        <Textarea
          id={`wf-design-note-${order.code}`}
          value={designNote}
          disabled={locked}
          onChange={(event) => setDesignNote(event.target.value)}
          rows={2}
          maxLength={DESIGN_NOTE_MAX}
        />
      </FormField>

      <FormField
        id={`wf-preflight-${order.code}`}
        label="Pre-flight"
        hint="DPI, CMYK, bleed, safe area, jumlah halaman, mata ayam."
      >
        <Textarea
          id={`wf-preflight-${order.code}`}
          value={preflightNote}
          disabled={locked}
          onChange={(event) => setPreflightNote(event.target.value)}
          rows={2}
          maxLength={PREFLIGHT_NOTE_MAX}
        />
      </FormField>

      {saved.verified_at && (
        <p className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--v2-success-fg)]">
          <CheckCircle2 aria-hidden="true" className="size-3.5" />
          Diverifikasi {saved.verified_by || 'admin'} · {tanggalJam(saved.verified_at)}
        </p>
      )}

      <div className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3 space-y-2.5">
        <label className="flex items-center justify-between gap-3 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5">
            <Truck aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
            Butuh tim lapangan / instalasi
          </span>
          <input
            type="checkbox"
            checked={fieldEnabled}
            disabled={locked}
            onChange={(event) => {
              setFieldEnabled(event.target.checked);
              if (event.target.checked && fieldStatus === 'belum') setFieldStatus('dijadwalkan');
              if (!event.target.checked) setFieldStatus('belum');
            }}
            className="size-4 accent-[var(--v2-bg-accent)] "
          />
        </label>

        {fieldEnabled && (
          <div className="space-y-3 border-t border-[var(--v2-border-base)] pt-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id={`wf-field-status-${order.code}`} label="Status lapangan">
                <Select
                  value={fieldStatus}
                  disabled={locked}
                  onValueChange={(value) => setFieldStatus(value as FieldStatus)}
                  options={FIELD_STATUSES.map((entry) => ({ value: entry.value, label: entry.label }))}
                  className="w-full"
                  aria-label="Status lapangan"
                />
              </FormField>
              <FormField id={`wf-field-time-${order.code}`} label="Jadwal berangkat">
                <DateTimePicker
                  id={`wf-field-time-${order.code}`}
                  aria-label="Jadwal berangkat"
                  value={scheduledAt}
                  disabled={locked}
                  onChange={setScheduledAt}
                />
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id={`wf-field-crew-${order.code}`} label="Kru">
                <Input id={`wf-field-crew-${order.code}`} value={crew} disabled={locked} onChange={(event) => setCrew(event.target.value)} placeholder="Mis. Bagas + Rian" maxLength={120} />
              </FormField>
              <FormField id={`wf-field-contact-${order.code}`} label="Kontak di lokasi">
                <Input id={`wf-field-contact-${order.code}`} value={contactName} disabled={locked} onChange={(event) => setContactName(event.target.value)} placeholder="Nama PIC pelanggan" maxLength={80} />
              </FormField>
            </div>
            <FormField id={`wf-field-address-${order.code}`} label="Alamat lokasi" hint="Wajib saat status bukan belum/batal.">
              <Input id={`wf-field-address-${order.code}`} value={address} disabled={locked} onChange={(event) => setAddress(event.target.value)} placeholder="Alamat lengkap + patokan" maxLength={300} />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id={`wf-field-before-${order.code}`} label="Foto sebelum (URL)">
                <Input id={`wf-field-before-${order.code}`} type="url" value={beforeUrl} disabled={locked} onChange={(event) => setBeforeUrl(event.target.value)} placeholder="https://..." />
              </FormField>
              <FormField id={`wf-field-after-${order.code}`} label="Foto sesudah (URL)">
                <Input id={`wf-field-after-${order.code}`} type="url" value={afterUrl} disabled={locked} onChange={(event) => setAfterUrl(event.target.value)} placeholder="https://..." />
              </FormField>
            </div>
            <FormField id={`wf-field-sign-${order.code}`} label="Nama penerima / tanda tangan" hint="Wajib saat status selesai.">
              <Input id={`wf-field-sign-${order.code}`} value={signature} disabled={locked} onChange={(event) => setSignature(event.target.value)} placeholder="Nama PIC yang menerima" maxLength={80} />
            </FormField>
            <FormField id={`wf-field-note-${order.code}`} label="Catatan lapangan">
              <Textarea id={`wf-field-note-${order.code}`} value={fieldNote} disabled={locked} onChange={(event) => setFieldNote(event.target.value)} rows={2} maxLength={400} />
            </FormField>
            {fieldStatus === 'selesai' && saved.field.completed_at && (
              <p className="font-mono text-[10px] text-[var(--v2-success-fg)]">
                Selesai {tanggalJam(saved.field.completed_at)} · {fieldStatusLabel(fieldStatus)}
              </p>
            )}
          </div>
        )}
      </div>

      {completionBlocker && (
        <p className="flex items-start gap-1.5 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          {completionBlocker}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2 text-xs text-[var(--v2-danger-fg)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-3">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
          <MapPin aria-hidden="true" className="size-3" />
          {fieldEnabled ? fieldStatusLabel(saved.field.status) : 'Tanpa instalasi'}
        </span>
        <Button
          type="button"
          size="sm"
          loading={saving}
          disabled={locked || !dirty}
          onClick={() => void save()}
        >
          {stage === 'siap' && !saved.verified_at ? (
            <>
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              Verifikasi &amp; simpan
            </>
          ) : (
            'Simpan workflow'
          )}
        </Button>
      </div>

      <section aria-label="Riwayat tahap SPK" className="border-t border-[var(--v2-border-base)] pt-3">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold">
          <History aria-hidden="true" className="size-3.5 text-[var(--v2-text-muted)]" />
          Riwayat tahap
          {(order.workflow?.history?.length ?? 0) > 0 && (
            <span className="rounded-full border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-1.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
              {order.workflow?.history?.length ?? 0}
            </span>
          )}
        </h4>
        {riwayat.length === 0 ? (
          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
            Belum ada perubahan tahap yang tercatat. Setiap perpindahan tahap dicatat server dengan aktor dan waktu.
          </p>
        ) : (
          <ol className="mt-2 space-y-2">
            {riwayat.map((event, index) => (
              <li
                key={`${event.at}-${event.to}-${index}`}
                className="flex items-start gap-2 text-[11px] leading-relaxed"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--v2-bg-accent)]"
                />
                <div className="min-w-0">
                  <p className="text-[var(--v2-text-muted)]">
                    {event.from && event.from !== event.to
                      ? `${designStageLabel(event.from)} → `
                      : ''}
                    <span className="font-medium text-[var(--v2-text-base)]">
                      {designStageLabel(event.to)}
                    </span>
                  </p>
                  <p className="font-mono text-[10px] text-[var(--v2-text-muted)]">
                    {event.actor} · {tanggalJam(event.at)}
                  </p>
                  {event.note && (
                    <p className="mt-0.5 text-[var(--v2-text-muted)]">{event.note}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  );
}
