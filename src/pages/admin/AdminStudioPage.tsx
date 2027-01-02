import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardCopy,
  Clock3,
  Download,
  ExternalLink,
  FolderOpen,
  PenTool,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UsersRound,
  X,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { WorkflowPanel } from '../../components/ui/WorkflowPanel';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { AppLink } from '../../lib/router';
import { deadlineBadgeInfo, rupiah, tanggal, tanggalJam } from '../../lib/format';
import {
  DESIGN_STAGES,
  designStageLabel,
  folderHref,
  spkText,
  workflowAlerts,
  workflowCompletionBlocker,
  workflowMetrics,
} from '../../lib/workflow';
import {
  analisisAntreanSpk,
  analisisSpk,
  type SpkInsight,
  type SpkTingkatRisiko,
} from '../../lib/spk-intelligence';
import {
  SPK_STAGE_LABEL,
  susunItemMesinSpk,
  type MesinSpkOrder,
} from '../../lib/spk-engine';
import type { DesignStage, Order } from '../../lib/types';
import { useAdminData } from './useAdminData';

const NEXT_STAGE: Partial<Record<DesignStage, { to: DesignStage; label: string }>> = {
  brief: { to: 'desain', label: 'Mulai desain' },
  desain: { to: 'verifikasi', label: 'Ajukan verifikasi' },
  revisi: { to: 'verifikasi', label: 'Kirim ulang' },
  verifikasi: { to: 'siap', label: 'Verifikasi' },
};

function StageBadge({ stage }: { stage: DesignStage }) {
  const tone: Record<DesignStage, string> = {
    brief: 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-deep)] text-[var(--v2-text-muted)]',
    desain: 'border-[var(--v2-border-focus)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ',
    verifikasi: 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
    revisi: 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]',
    siap: 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
    tidak_wajib: 'border-[var(--v2-border-base)] bg-transparent text-[var(--v2-text-muted)]',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold ${tone[stage]}`}>
      <PenTool aria-hidden="true" className="size-3" />
      {designStageLabel(stage)}
    </span>
  );
}

function MetricCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint: string;
  tone?: 'default' | 'warn' | 'danger' | 'ok';
}) {
  const toneClass =
    tone === 'danger'
      ? 'text-[var(--v2-danger-fg)]'
      : tone === 'warn'
        ? 'text-[var(--v2-warning-fg)]'
        : tone === 'ok'
          ? 'text-[var(--v2-success-fg)]'
          : 'text-[var(--v2-text-base)]';
  return (
    <div className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5">
      <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">{label}</p>
      <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--v2-text-muted)]">{hint}</p>
    </div>
  );
}

const RISK_TONE: Record<SpkTingkatRisiko, string> = {
  kritis: 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]',
  waspada: 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]',
  aman: 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]',
};

const RISK_LABEL: Record<SpkTingkatRisiko, string> = {
  kritis: 'Kritis',
  waspada: 'Waspada',
  aman: 'Aman',
};

function RiskPill({ tingkat, risiko }: { tingkat: SpkTingkatRisiko; risiko: number }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold ${RISK_TONE[tingkat]}`}
      title={`Skor risiko ${risiko} dari 100`}
    >
      <BrainCircuit aria-hidden="true" className="size-3" />
      {RISK_LABEL[tingkat]} · {risiko}
    </span>
  );
}

function SmartStat({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: number;
  tone?: 'default' | 'warn' | 'danger' | 'ok';
}) {
  const toneClass =
    tone === 'danger'
      ? 'text-[var(--v2-danger-fg)]'
      : tone === 'warn'
        ? 'text-[var(--v2-warning-fg)]'
        : tone === 'ok'
          ? 'text-[var(--v2-success-fg)]'
          : 'text-[var(--v2-text-base)]';
  return (
    <div className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 py-2">
      <dt className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">{label}</dt>
      <dd className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${toneClass}`}>{value}</dd>
    </div>
  );
}

function aksiBisaLangsung(insight: SpkInsight): boolean {
  return Boolean(
    (insight.aksi.bolehLanjut && insight.aksi.targetStage) ||
      (insight.aksi.jenis === 'tugaskan' && insight.saranDesainer),
  );
}

export function AdminStudioPage() {
  const { data, loading, error, reload } = useAdminData();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'aktif' | DesignStage | 'semua'>('aktif');
  const [designerFilter, setDesignerFilter] = useState('semua');
  const [sortMode, setSortMode] = useState<'cerdas' | 'tahap'>('cerdas');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const orders = data?.orders ?? [];
  const proofStatusByCode = data?.proofStatus;
  const activeOrders = useMemo(
    () => orders.filter((order) => order.status !== 'selesai' && order.status !== 'batal'),
    [orders],
  );
  const metrics = useMemo(() => workflowMetrics(orders), [orders]);
  const alerts = useMemo(() => workflowAlerts(orders), [orders]);
  const analisis = useMemo(
    () => analisisAntreanSpk(orders, { proofStatusByCode: proofStatusByCode ?? {} }),
    [orders, proofStatusByCode],
  );
  const insightByCode = useMemo(
    () => new Map(analisis.items.map((item) => [item.orderCode, item])),
    [analisis],
  );
  const mesinByCode = useMemo(() => {
    const map = new Map<string, MesinSpkOrder>();
    for (const order of activeOrders) {
      const insight = insightByCode.get(order.code);
      if (!insight) continue;
      map.set(
        order.code,
        susunItemMesinSpk(order, insight, proofStatusByCode?.[order.code]),
      );
    }
    return map;
  }, [activeOrders, insightByCode, proofStatusByCode]);

  const designers = useMemo(() => {
    const set = new Set<string>();
    for (const order of activeOrders) {
      const designer = (order.workflow?.designer ?? '').trim();
      if (designer) set.add(designer);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'id'));
  }, [activeOrders]);

  const workload = useMemo(() => {
    const map = new Map<string, { total: number; revisi: number; siap: number }>();
    for (const order of activeOrders) {
      const name = (order.workflow?.designer ?? '').trim() || 'Belum ada PIC';
      const entry = map.get(name) ?? { total: 0, revisi: 0, siap: 0 };
      entry.total += 1;
      if (order.workflow.design_stage === 'revisi') entry.revisi += 1;
      if (order.workflow.design_stage === 'siap') entry.siap += 1;
      map.set(name, entry);
    }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [activeOrders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeOrders
      .filter((order) => {
        const stage = order.workflow.design_stage;
        if (stageFilter === 'aktif') {
          if (stage === 'siap' || stage === 'tidak_wajib') return false;
        } else if (stageFilter !== 'semua' && stage !== stageFilter) {
          return false;
        }
        if (designerFilter !== 'semua' && ((order.workflow?.designer ?? '').trim() || 'Belum ada PIC') !== designerFilter) {
          return false;
        }
        if (q) {
          const hay = `${order.code} ${order.name} ${order.service_label} ${order.workflow.designer} ${order.workflow.spk_no}`
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const deadlineDiff =
          new Date(a.deadline_at ?? '9999').getTime() - new Date(b.deadline_at ?? '9999').getTime();
        if (sortMode === 'cerdas') {
          const riskDiff =
            (insightByCode.get(b.code)?.risiko ?? 0) - (insightByCode.get(a.code)?.risiko ?? 0);
          return riskDiff !== 0 ? riskDiff : deadlineDiff;
        }
        const stageRank = (stage: DesignStage) => {
          if (stage === 'revisi') return 0;
          if (stage === 'verifikasi') return 1;
          if (stage === 'brief') return 2;
          if (stage === 'desain') return 3;
          if (stage === 'siap') return 4;
          return 5;
        };
        const rankDiff = stageRank(a.workflow.design_stage) - stageRank(b.workflow.design_stage);
        return rankDiff !== 0 ? rankDiff : deadlineDiff;
      });
  }, [activeOrders, query, stageFilter, designerFilter, sortMode, insightByCode]);

  const selectedOrder = selected ? orders.find((order) => order.code === selected) ?? null : null;
  const selectedInsight = useMemo(
    () =>
      selectedOrder
        ? analisisSpk(selectedOrder, {
            proofStatus: proofStatusByCode?.[selectedOrder.code],
            semuaOrder: orders,
          })
        : null,
    [selectedOrder, proofStatusByCode, orders],
  );
  const selectedMesin = useMemo(
    () =>
      selectedOrder && selectedInsight
        ? susunItemMesinSpk(
            selectedOrder,
            selectedInsight,
            proofStatusByCode?.[selectedOrder.code],
          )
        : null,
    [selectedOrder, selectedInsight, proofStatusByCode],
  );

  const advance = async (order: Order, to: DesignStage) => {
    if (busy) return;
    setBusy(order.code);
    try {
      if (to === 'siap') {
        if (!(order.workflow?.designer ?? '').trim()) throw new Error('Isi nama desainer dulu di panel detail.');
        if (!(order.workflow?.folder_url ?? '').trim()) throw new Error('Isi folder kerja dulu di panel detail.');
      }
      const res = await api.adminUpdateOrderDesign(order.code, { workflow: { design_stage: to } });
      showToast(`${order.code} → ${designStageLabel(to)}.`, 'success');
      setSelected(res.order.code);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memindahkan tahap desain.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const assignDesigner = async (order: Order, designer: string) => {
    if (busy) return;
    setBusy(order.code);
    try {
      await api.adminUpdateOrderDesign(order.code, { workflow: { designer } });
      showToast(`${order.code} ditugaskan ke ${designer}.`, 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menugaskan desainer.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const jalankanAksiCerdas = (order: Order, insight: SpkInsight) => {
    if (insight.aksi.jenis === 'tugaskan' && insight.saranDesainer) {
      void assignDesigner(order, insight.saranDesainer.nama);
      return;
    }
    if (insight.aksi.bolehLanjut && insight.aksi.targetStage) {
      void advance(order, insight.aksi.targetStage);
      return;
    }
    setSelected(order.code);
  };

  const copySpk = async (order: Order) => {
    const result = await copyText(spkText(order));
    if (result.ok) {
      showToast('SPK disalin.', 'success');
    } else {
      showToast(copyFailureMessage('SPK', result), 'error');
    }
  };

  const downloadSpk = (order: Order) => {
    const blob = new Blob([spkText(order)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${order.workflow.spk_no}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell
      active="studio"
      title="Studio & SPK"
      actions={
        <Button variant="secondary" size="sm" onClick={() => void reload()} loading={loading}>
          <RefreshCw aria-hidden="true" className="size-3.5" />
          Muat ulang
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-6">
          <MetricCard label="Brief" value={metrics.brief} hint="Belum mulai desain" />
          <MetricCard label="Dikerjakan" value={metrics.desain} hint="Sedang digarap" />
          <MetricCard label="Cek desain" value={metrics.verifikasi} hint="Menunggu verifikasi" tone="warn" />
          <MetricCard label="Revisi" value={metrics.revisi} hint="Perlu perbaikan" tone="danger" />
          <MetricCard label="Siap produksi" value={metrics.siap} hint="Sudah diverifikasi" tone="ok" />
          <MetricCard label="Tanpa PIC" value={metrics.belumAdaDesainer} hint="Belum ada desainer" tone={metrics.belumAdaDesainer > 0 ? 'warn' : 'default'} />
        </div>

        <section
          aria-labelledby="spk-cerdas-title"
          className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-accent)] ">
                <Sparkles aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0">
                <h2 id="spk-cerdas-title" className="text-sm font-semibold">SPK Cerdas</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                  Triage risiko dari tenggat, tahap desain, proof, pembayaran, QC, dan beban desainer.
                </p>
              </div>
            </div>
            <p className="font-mono text-[10px] leading-relaxed text-[var(--v2-text-muted)]">
              Risiko rata-rata{' '}
              <span className="font-semibold text-[var(--v2-text-base)]">{analisis.ringkasan.risikoRataRata}</span>/100
              {analisis.ringkasan.menungguPembayaran > 0
                ? ` · Bayar tertunda ${analisis.ringkasan.menungguPembayaran}`
                : ''}
              {analisis.ringkasan.desainerPalingLonggar
                ? ` · Paling longgar: ${analisis.ringkasan.desainerPalingLonggar}`
                : ''}
            </p>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            <SmartStat label="Kritis" value={analisis.ringkasan.kritis} tone={analisis.ringkasan.kritis > 0 ? 'danger' : 'default'} />
            <SmartStat label="Waspada" value={analisis.ringkasan.waspada} tone={analisis.ringkasan.waspada > 0 ? 'warn' : 'default'} />
            <SmartStat label="Terlambat" value={analisis.ringkasan.terlambat} tone={analisis.ringkasan.terlambat > 0 ? 'danger' : 'default'} />
            <SmartStat label="Mepet ≤72 jam" value={analisis.ringkasan.mepet72Jam} tone={analisis.ringkasan.mepet72Jam > 0 ? 'warn' : 'default'} />
            <SmartStat label="Tanpa PIC" value={analisis.ringkasan.tanpaPic} tone={analisis.ringkasan.tanpaPic > 0 ? 'warn' : 'default'} />
            <SmartStat label="Siap produksi" value={analisis.ringkasan.siapProduksi} tone={analisis.ringkasan.siapProduksi > 0 ? 'ok' : 'default'} />
          </dl>

          {analisis.items.length > 0 ? (
            <div className="mt-3">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
                Prioritas penanganan
              </p>
              <ol className="mt-1.5 grid gap-1.5">
                {analisis.items.slice(0, 4).map((item) => {
                  const order = orders.find((row) => row.code === item.orderCode);
                  if (!order) return null;
                  return (
                    <li key={item.orderCode}>
                      <button
                        type="button"
                        onClick={() => setSelected(item.orderCode)}
                        className="flex min-h-11 w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 py-2.5 text-left transition-colors hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
                      >
                        <RiskPill tingkat={item.tingkat} risiko={item.risiko} />
                        <span className="font-mono text-[11px] font-semibold">{order.code}</span>
                        <span className="min-w-0 flex-1 truncate text-xs text-[var(--v2-text-muted)]">
                          {order.name} · {order.service_label}
                        </span>
                        <span className="text-[11px] text-[var(--v2-text-muted)]">{item.alasanUtama}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--v2-text-accent)]">
                          {item.aksi.label}
                          <ArrowRight aria-hidden="true" className="size-3" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <p className="mt-3 rounded-md border border-dashed border-[var(--v2-border-base)] px-3 py-2 text-xs text-[var(--v2-text-muted)]">
              Tidak ada SPK aktif untuk dianalisis.
            </p>
          )}
        </section>

        {alerts.length > 0 && (
          <section className="rounded-lg border border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] p-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle aria-hidden="true" className="size-4 text-[var(--v2-warning-fg)]" />
              <h2 className="text-sm font-semibold text-[var(--v2-warning-fg)]">Peringatan sebelum produksi</h2>
              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--v2-warning-fg)]">{alerts.length}</span>
            </div>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {alerts.slice(0, 6).map((alert) => (
                <li key={`${alert.level}-${alert.orderCode}-${alert.message}`}>
                  <button
                    type="button"
                    onClick={() => setSelected(alert.orderCode)}
                    className="w-full text-left text-xs text-[var(--v2-warning-fg)] underline-offset-2 hover:underline"
                  >
                    {alert.message}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--v2-border-base)] p-3">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari kode, pelanggan, SPK, desainer…"
                className="pl-8"
                aria-label="Cari pesanan desain"
              />
            </div>
            <Select
              value={stageFilter}
              onValueChange={(value) => setStageFilter(value as typeof stageFilter)}
              options={[
                { value: 'aktif', label: 'Belum siap' },
                ...DESIGN_STAGES.map((stage) => ({ value: stage.value, label: stage.label })),
                { value: 'semua', label: 'Semua tahap' },
              ]}
              className="w-full sm:w-40"
              aria-label="Filter tahap desain"
            />
            <Select
              value={designerFilter}
              onValueChange={setDesignerFilter}
              options={[
                { value: 'semua', label: 'Semua desainer' },
                ...designers.map((name) => ({ value: name, label: name })),
                { value: 'Belum ada PIC', label: 'Belum ada PIC' },
              ]}
              className="w-full sm:w-44"
              aria-label="Filter desainer"
            />
            <Select
              value={sortMode}
              onValueChange={(value) => setSortMode(value as typeof sortMode)}
              options={[
                { value: 'cerdas', label: 'Urut: Cerdas' },
                { value: 'tahap', label: 'Urut: Tahap' },
              ]}
              className="w-full sm:w-36"
              aria-label="Urutkan SPK"
            />
            <span className="ml-auto font-mono text-[11px] text-[var(--v2-text-muted)]">{filtered.length} SPK</span>
          </div>

          {workload.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-b border-[var(--v2-border-base)] px-3 py-2">
              {workload.map(([name, stat]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setDesignerFilter(name)}
                  className={`inline-flex items-center gap-1.5 rounded-[4px] border-[0.5px] px-2 py-1 font-mono text-[10px] cursor-pointer ${
                    designerFilter === name
                      ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]'
                      : 'border-[var(--v2-border-base)] text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  <UsersRound aria-hidden="true" className="size-3" />
                  {name} · {stat.total}
                  {stat.revisi > 0 && <span className="text-[var(--v2-danger-fg)]">· {stat.revisi} revisi</span>}
                </button>
              ))}
            </div>
          )}

          {loading && !data ? (
            <LoadingSkeleton rows={4} />
          ) : error ? (
            <ErrorState title="Gagal memuat studio" description={error} onRetry={() => void reload()} />
          ) : filtered.length === 0 ? (
            <EmptyState title="Tidak ada SPK di tahap ini" description="Ubah filter atau tunggu pesanan baru masuk." />
          ) : (
            <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2">
              {filtered.map((order) => {
                const deadline = deadlineBadgeInfo(order.deadline_at, order.status);
                const next = NEXT_STAGE[order.workflow.design_stage];
                const blocker = workflowCompletionBlocker(order.workflow);
                const folder = folderHref(order.workflow.folder_url);
                const insight = insightByCode.get(order.code) ?? null;
                const mesin = mesinByCode.get(order.code) ?? null;
                const smartDirect = insight ? aksiBisaLangsung(insight) : false;
                const smartAssign =
                  insight?.aksi.jenis === 'tugaskan' && insight.saranDesainer
                    ? insight.saranDesainer
                    : null;
                return (
                  <article key={order.code} className="min-w-0 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StageBadge stage={order.workflow.design_stage} />
                          {insight && (
                            <RiskPill tingkat={insight.tingkat} risiko={insight.risiko} />
                          )}
                          {deadline && (
                            <span className={`inline-flex items-center gap-1 rounded-[4px] border-[0.5px] px-1.5 py-0.5 font-mono text-[10px] ${
                              deadline.tone === 'overdue'
                                ? 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]'
                                : 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                            }`}>
                              <Clock3 aria-hidden="true" className="size-3" />
                              {deadline.label}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 truncate text-sm font-semibold">{order.name}</h3>
                        <p className="truncate font-mono text-[10px] text-[var(--v2-text-muted)]">
                          {order.workflow.spk_no} · {order.code} · {order.service_label}
                        </p>
                      </div>
                      <p className="shrink-0 font-mono text-xs font-semibold">{rupiah(order.price)}</p>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                      <div className="flex justify-between gap-2"><dt className="text-[var(--v2-text-muted)]">Desainer</dt><dd className="truncate text-right">{order.workflow.designer || '—'}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-[var(--v2-text-muted)]">Deadline</dt><dd className="text-right">{order.deadline_at ? tanggal(order.deadline_at) : '—'}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-[var(--v2-text-muted)]">Diperbarui</dt><dd className="text-right">{tanggalJam(order.workflow.updated_at)}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-[var(--v2-text-muted)]">Lapangan</dt><dd className="text-right">{order.workflow.field.enabled ? order.workflow.field.status : '—'}</dd></div>
                    </dl>

                    {order.workflow.design_note && (
                      <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
                        {order.workflow.design_note}
                      </p>
                    )}
                    {insight && (
                      <div className="mt-2.5 space-y-1 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-2">
                        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
                          <BrainCircuit aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-text-accent)]" />
                          <span>
                            {!smartDirect && (
                              <span className="font-medium text-[var(--v2-text-base)]">
                                Saran: {insight.aksi.label}.{' '}
                              </span>
                            )}
                            {insight.aksi.alasan}
                          </span>
                        </p>
                        {insight.faktor.length > 1 && (
                          <p className="text-[10px] leading-relaxed text-[var(--v2-text-muted)]">
                            Pemicu: {insight.faktor.slice(0, 3).map((faktor) => faktor.label).join(' · ')}
                          </p>
                        )}
                      </div>
                    )}
                    {mesin && (
                      <div className="mt-2 min-w-0 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2.5 py-2">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                          <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
                            Tahap SPK
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
                            {mesin.progres}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-medium">
                          {SPK_STAGE_LABEL[mesin.tahap]}
                        </p>
                        <div
                          className="mt-1 h-1 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]"
                          role="progressbar"
                          aria-label={`Progres SPK ${order.code}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={mesin.progres}
                        >
                          <div
                            className="h-full rounded-[2px] bg-[var(--v2-bg-accent)]"
                            style={{ width: `${mesin.progres}%` }}
                          />
                        </div>
                        <p
                          className={`mt-1 text-[10px] leading-relaxed ${
                            mesin.blocker.length > 0
                              ? 'text-[var(--v2-warning-fg)]'
                              : 'text-[var(--v2-success-fg)]'
                          }`}
                        >
                          {mesin.blocker.length > 0
                            ? `${mesin.blocker.length} gerbang belum lolos: ${mesin.blocker[0]}`
                            : 'Semua gerbang SPK lolos.'}
                        </p>
                      </div>
                    )}
                    {blocker && order.workflow.design_stage === 'verifikasi' && (
                      <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-[var(--v2-warning-fg)]">
                        <AlertTriangle aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
                        {blocker}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--v2-border-base)] pt-2.5">
                      {insight && smartDirect && (
                        <Button
                          size="sm"
                          loading={busy === order.code}
                          disabled={busy !== null}
                          onClick={() => jalankanAksiCerdas(order, insight)}
                        >
                          {smartAssign ? (
                            <UserPlus aria-hidden="true" className="size-3.5" />
                          ) : null}
                          {smartAssign ? `Tugaskan ${smartAssign.nama}` : insight.aksi.label}
                          {!smartAssign && <ArrowRight aria-hidden="true" className="size-3.5" />}
                        </Button>
                      )}
                      {next && (!smartDirect || smartAssign || insight?.aksi.targetStage !== next.to) && (
                        <Button
                          size="sm"
                          variant={smartDirect ? 'secondary' : 'primary'}
                          loading={!smartDirect && busy === order.code}
                          disabled={busy !== null}
                          onClick={() => void advance(order, next.to)}
                        >
                          {next.label}
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelected(order.code)}
                        className="rounded-md border border-[var(--v2-border-base)] px-2 py-1.5 text-xs font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] cursor-pointer"
                      >
                        Detail
                      </button>
                      {folder && (
                        <a href={folder} target="_blank" rel="noreferrer" className="rounded-md px-2 py-1.5 text-xs font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-bg-layer-02)]" aria-label={`Buka folder ${order.code}`}>
                          <FolderOpen aria-hidden="true" className="size-3.5" />
                        </a>
                      )}
                      <button type="button" onClick={() => void copySpk(order)} className="rounded-md px-2 py-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer" aria-label={`Salin SPK ${order.code}`}>
                        <ClipboardCopy aria-hidden="true" className="size-3.5" />
                      </button>
                      <button type="button" onClick={() => downloadSpk(order)} className="rounded-md px-2 py-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer" aria-label={`Unduh SPK ${order.code}`}>
                        <Download aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
          Alur: brief → desain → verifikasi → siap. Revisi bisa dibuka dari panel detail dengan alasan wajib.
          Pesanan tidak bisa ditutup sebelum desain siap dan QC lolos.{' '}
          <AppLink href="/admin" className="text-[var(--v2-text-accent)] hover:underline">Buka daftar pesanan</AppLink>
        </p>
      </div>

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35" onClick={() => setSelected(null)}>
          <aside
            className="h-full w-full max-w-2xl overflow-y-auto border-l border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)]"
            onClick={(event) => event.stopPropagation()}
            aria-label={`Detail SPK ${selectedOrder.code}`}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]/95 px-4 py-3 backdrop-blur">
              <div className="min-w-0">
                <p className="font-mono text-[10px] text-[var(--v2-text-muted)]">{selectedOrder.workflow.spk_no}</p>
                <h2 className="truncate text-sm font-semibold">{selectedOrder.name} · {selectedOrder.code}</h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-md p-1.5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer" aria-label="Tutup detail SPK">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-4">
              <section className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StageBadge stage={selectedOrder.workflow.design_stage} />
                  <span className="font-mono text-[10px] text-[var(--v2-text-muted)]">{selectedOrder.service_label}</span>
                  <span className="ml-auto font-mono text-xs font-semibold">{rupiah(selectedOrder.price)}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--v2-text-muted)]">
                  {selectedOrder.brief || 'Tanpa brief tambahan.'}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedOrder.workflow.folder_url && (
                    <a href={folderHref(selectedOrder.workflow.folder_url) ?? '#'} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-[var(--v2-border-base)] px-2 py-1 text-[11px] font-medium text-[var(--v2-text-accent)] hover:bg-[var(--v2-bg-layer-02)]">
                      <ExternalLink aria-hidden="true" className="size-3" />
                      Folder kerja
                    </a>
                  )}
                  <a href={`https://wa.me/${selectedOrder.wa.replace(/\D/g, '').replace(/^0/, '62')}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-[var(--v2-border-base)] px-2 py-1 text-[11px] font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]">
                    WhatsApp pelanggan
                  </a>
                  <AppLink href="/admin" className="inline-flex items-center gap-1 rounded-md border border-[var(--v2-border-base)] px-2 py-1 text-[11px] font-medium text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)]">
                    Buka pesanan
                  </AppLink>
                </div>
              </section>

              {selectedInsight && (
                <section
                  aria-labelledby="spk-insight-title"
                  className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <BrainCircuit aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />
                    <h3 id="spk-insight-title" className="text-sm font-semibold">
                      Analisis SPK Cerdas
                    </h3>
                    <span className="ml-auto">
                      <RiskPill tingkat={selectedInsight.tingkat} risiko={selectedInsight.risiko} />
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--v2-text-muted)]">
                    <span className="font-medium text-[var(--v2-text-base)]">
                      {selectedInsight.aksi.label}
                    </span>{' '}
                    — {selectedInsight.aksi.alasan}
                  </p>
                  {aksiBisaLangsung(selectedInsight) && (
                    <Button
                      size="sm"
                      loading={busy === selectedOrder.code}
                      disabled={busy !== null}
                      onClick={() => jalankanAksiCerdas(selectedOrder, selectedInsight)}
                    >
                      {selectedInsight.aksi.jenis === 'tugaskan' && selectedInsight.saranDesainer ? (
                        <>
                          <UserPlus aria-hidden="true" className="size-3.5" />
                          Tugaskan {selectedInsight.saranDesainer.nama}
                        </>
                      ) : (
                        <>
                          {selectedInsight.aksi.label}
                          <ArrowRight aria-hidden="true" className="size-3.5" />
                        </>
                      )}
                    </Button>
                  )}
                  {selectedInsight.faktor.length > 0 && (
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
                        Faktor risiko
                      </p>
                      <ul className="mt-1 space-y-1">
                        {selectedInsight.faktor.slice(0, 5).map((faktor) => (
                          <li
                            key={faktor.kode}
                            className="flex items-start justify-between gap-2 text-[11px] leading-relaxed"
                          >
                            <span className="text-[var(--v2-text-muted)]">{faktor.label}</span>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--v2-text-muted)]">
                              +{faktor.bobot}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
                      Checklist SPK
                    </p>
                    <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                      {selectedInsight.langkah.map((langkah) => (
                        <li
                          key={langkah.kode}
                          className="flex items-start gap-1.5 text-[11px] leading-relaxed"
                        >
                          {langkah.selesai ? (
                            <CheckCircle2
                              aria-hidden="true"
                              className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-success-fg)]"
                            />
                          ) : (
                            <AlertTriangle
                              aria-hidden="true"
                              className={`mt-0.5 size-3.5 shrink-0 ${
                                langkah.wajib
                                  ? 'text-[var(--v2-warning-fg)]'
                                  : 'text-[var(--v2-text-muted)]'
                              }`}
                            />
                          )}
                          <span
                            className={
                              langkah.selesai
                                ? 'text-[var(--v2-text-muted)]'
                                : langkah.wajib
                                  ? 'text-[var(--v2-warning-fg)]'
                                  : 'text-[var(--v2-text-muted)]'
                            }
                          >
                            {langkah.label}
                            {!langkah.selesai && !langkah.wajib ? ' (opsional)' : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {selectedInsight.kurang.length > 0 && (
                    <p className="text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
                      Kurang: {selectedInsight.kurang.join(', ')}
                    </p>
                  )}
                </section>
              )}

              {selectedMesin && (
                <section
                  aria-labelledby="spk-engine-title"
                  className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldCheck aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />
                    <h3 id="spk-engine-title" className="text-sm font-semibold">
                      Mesin SPK
                    </h3>
                    <span className="ml-auto font-mono text-[10px] tabular-nums text-[var(--v2-text-muted)]">
                      {selectedMesin.progres}% - {SPK_STAGE_LABEL[selectedMesin.tahap]}
                    </span>
                  </div>
                  <div
                    className="h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]"
                    role="progressbar"
                    aria-label={`Progres SPK ${selectedOrder.code}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={selectedMesin.progres}
                  >
                    <div
                      className="h-full rounded-[2px] bg-[var(--v2-bg-accent)]"
                      style={{ width: `${selectedMesin.progres}%` }}
                    />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
                      Gerbang SPK
                    </p>
                    <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                      {selectedMesin.gerbang.map((gate) => (
                        <li key={gate.kode} className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                          {gate.lolos ? (
                            <CheckCircle2
                              aria-hidden="true"
                              className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-success-fg)]"
                            />
                          ) : (
                            <AlertTriangle
                              aria-hidden="true"
                              className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-warning-fg)]"
                            />
                          )}
                          <span
                            className={
                              gate.lolos
                                ? 'text-[var(--v2-text-muted)]'
                                : 'text-[var(--v2-warning-fg)]'
                            }
                          >
                            <span className="font-medium">{gate.label}:</span> {gate.pesan}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {selectedMesin.transisiSah.length > 0 && (
                    <p className="text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
                      Transisi sah: {selectedMesin.transisiSah.map((stage) => SPK_STAGE_LABEL[stage]).join(', ')}
                    </p>
                  )}
                  {selectedMesin.peringatan.length > 0 && (
                    <p className="text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
                      Peringatan: {selectedMesin.peringatan.join(' ')}
                    </p>
                  )}
                </section>
              )}

              <WorkflowPanel
                key={`studio-${selectedOrder.code}`}
                order={selectedOrder}
                latestProofStatus={data?.proofStatus?.[selectedOrder.code]}
                onOrderChange={() => void reload()}
              />

              {selectedOrder.workflow.design_stage === 'siap' && (
                <p className="flex items-center gap-1.5 rounded-md border border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]">
                  <CheckCircle2 aria-hidden="true" className="size-3.5" />
                  Desain terverifikasi dan siap masuk produksi.
                </p>
              )}
              {selectedOrder.workflow.verified_at && (
                <p className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
                  <ShieldCheck aria-hidden="true" className="size-3" />
                  Diverifikasi {selectedOrder.workflow.verified_by || 'admin'} · {tanggalJam(selectedOrder.workflow.verified_at)}
                </p>
              )}
            </div>
          </aside>
        </div>
      )}
    </AdminShell>
  );
}
