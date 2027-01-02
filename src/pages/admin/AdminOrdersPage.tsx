import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Columns3,
  Copy,
  ExternalLink,
  FileCheck2,
  ListChecks,
  PenTool,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  X,
} from '../../components/ui/d2-icons';
import { AdminShell } from '../../components/layout/AdminShell';
import { useAdminData } from './useAdminData';
import { api } from '../../lib/api';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { AppLink } from '../../lib/router';
import {
  deadlineBadgeInfo,
  digitsOnly,
  formatIdInput,
  jam,
  rupiah,
  tanggal,
  tanggalJam,
  waHref,
} from '../../lib/format';
import {
  buildCsv,
  csvDateStamp,
  downloadCsv,
  filterByDateRange,
  type CsvColumn,
} from '../../lib/export-csv';
import {
  DATE_PRESETS,
  parseQuickDate,
  presetRange,
  rangeLabel,
  type DatePreset,
} from '../../lib/date-filter';
import { STATUS_META, STATUSES, allowedStatuses } from '../../lib/status';
import { computeOrderMetrics } from '../../lib/analytics';
import { productionProgress } from '../../lib/production';
import { detectProductionBottleneck } from '../../lib/production-bottleneck';
import { buildDailyOwnerReport } from '../../lib/daily-report';
import { qcCompletionBlocker, qcMetrics } from '../../lib/qc';
import { workflowCompletionBlocker, workflowMetrics } from '../../lib/workflow';
import { useLiveNow } from '../../lib/use-live-now';
import {
  hitungTerlambat,
  itemPapanDariOrder,
  kelompokkanPerTahap,
} from '../../lib/papan-produksi';
import {
  deadlineInputToIso,
  deadlineInputValue,
  shiftDeadlineInput,
} from '../../lib/deadline-input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { AnimatedNumber } from '../../components/ui/AnimatedNumber';
import { AnimatedRupiah } from '../../components/ui/AnimatedRupiah';
import { CustomerNameBadge } from '../../components/ui/CustomerNameBadge';
import { Button } from '../../components/ui/Button';
import { FormField, Input, Select, Textarea } from '../../components/ui/Input';
import { DateTimePicker } from '../../components/ui/DatePicker';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState, ErrorState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { DriveFileVerifier } from '../../components/admin/DriveFileVerifier';
import { ReportExportBar } from '../../components/admin/ReportExportBar';
import { OrderConversation } from '../../components/ui/OrderConversation';
import { CollapsibleSection } from '../../components/ui/CollapsibleSection';
import { OrderProofPanel } from '../../components/ui/OrderProofPanel';
import { ProductionChecklist } from '../../components/ui/ProductionChecklist';
import { QcPanel } from '../../components/ui/QcPanel';
import { PickupPanel } from '../../components/ui/PickupPanel';
import { WorkflowPanel } from '../../components/ui/WorkflowPanel';
import type { Order, OrderStatus, ProductionTask, ProofStatus } from '../../lib/types';

type OrderFilter =
  | 'all'
  | OrderStatus
  | 'unpaid'
  | 'overdue'
  | 'soon'
  | 'cancel'
  | 'messages'
  | 'proofs'
  | 'checklist'
  | 'qc'
  | 'design';
type ViewMode = 'table' | 'board';

const BOARD_STAGES = ['menunggu', 'dikerjakan', 'revisi', 'selesai'] as const;
type BoardStage = (typeof BOARD_STAGES)[number];

function ChecklistMini({ tasks }: { tasks?: ProductionTask[] }) {
  const progress = productionProgress(tasks);
  if (progress.total === 0) return null;
  return (
    <p
      title={`${progress.done} dari ${progress.total} tahap produksi selesai`}
      className={`inline-flex items-center gap-1 font-mono text-[10px] tabular-nums ${
        progress.complete ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-text-muted)]'
      }`}
    >
      <ListChecks aria-hidden="true" className="size-3" />
      {progress.done}/{progress.total} tahap · {progress.percent}%
    </p>
  );
}

function QcOrderBadge({ qc, status }: { qc?: Order['qc']; status: OrderStatus }) {
  if (status === 'selesai' || status === 'batal') return null;
  const qcStatus = qc?.status ?? 'tidak_wajib';
  if (qcStatus === 'rework') {
    return (
      <p className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-danger-fg)]">
        <ShieldCheck aria-hidden="true" className="size-3" />
        QC rework
      </p>
    );
  }
  if (qcStatus === 'belum' && (status === 'dikerjakan' || status === 'revisi')) {
    return (
      <p className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-warning-fg)]">
        <ShieldCheck aria-hidden="true" className="size-3" />
        QC belum
      </p>
    );
  }
  return null;
}

function WorkflowOrderBadge({ workflow, status }: { workflow: Order['workflow']; status: OrderStatus }) {
  if (status === 'selesai' || status === 'batal') return null;
  const stage = workflow.design_stage;
  if (stage === 'revisi') {
    return (
      <p className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-danger-fg)]">
        <PenTool aria-hidden="true" className="size-3" />
        Revisi desain
      </p>
    );
  }
  if (stage === 'verifikasi') {
    return (
      <p className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-warning-fg)]">
        <PenTool aria-hidden="true" className="size-3" />
        Cek desain
      </p>
    );
  }
  if (stage === 'siap') {
    return (
      <p className="mt-1 inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-success-fg)]">
        <PenTool aria-hidden="true" className="size-3" />
        Desain siap
      </p>
    );
  }
  return null;
}

function ProofOrderBadge({ status }: { status?: ProofStatus }) {
  if (status === 'revisi') {
    return (
      <p className="mt-1 inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-text-base)]">
        <FileCheck2 aria-hidden="true" className="size-3" />
        Minta revisi desain
      </p>
    );
  }
  if (status === 'menunggu') {
    return (
      <p className="mt-1 inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-warning-fg)]">
        <FileCheck2 aria-hidden="true" className="size-3" />
        Menunggu approval
      </p>
    );
  }
  return null;
}

export function AdminOrdersPage() {
  const { data, loading, error, reload } = useAdminData();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<OrderFilter>('all');
  const [query, setQuery] = useState('');
  // Filter tanggal cepat (§7.1): ketik 051226 atau pilih preset.
  const [dateQuery, setDateQuery] = useState('');
  const [datePreset, setDatePreset] = useState<'' | DatePreset>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [serviceFilter, setServiceFilter] = useState('semua');
  const [picFilter, setPicFilter] = useState('semua');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'ONLINE' | 'OFFLINE_STORE' | 'OFFLINE_WHATSAPP'>('all');
  const [fileStatusFilter, setFileStatusFilter] = useState<'all' | 'belum_ada' | 'link_dikirim' | 'upload_web' | 'perlu_follow_up' | 'siap_cetak'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'normal' | 'urgent'>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'lunas' | 'belum_bayar' | 'pending_review' | 'rejected'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [readOverrides, setReadOverrides] = useState<Record<string, boolean>>({});
  const [proofOverrides, setProofOverrides] = useState<Record<string, ProofStatus>>({});

  const [editStatus, setEditStatus] = useState<OrderStatus>('menunggu');
  const [editPaid, setEditPaid] = useState(false);
  const [editPrice, setEditPrice] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editOrderType, setEditOrderType] = useState<string>('ONLINE');
  const [editFileStatus, setEditFileStatus] = useState<string>('belum_ada');
  const [editSpecSummary, setEditSpecSummary] = useState('');
  const [editPriority, setEditPriority] = useState<'normal'|'urgent'>('normal');
  const [savingOrder, setSavingOrder] = useState(false);
  const [cancelSaving, setCancelSaving] = useState<'' | 'approve' | 'reject'>('');
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newOrder, setNewOrder] = useState({
    name: '',
    wa: '',
    serviceId: '',
    brief: '',
    fileLink: '',
    orderType: 'OFFLINE_STORE',
    fileStatus: 'belum_ada',
    specSummary: '',
    deadlineAt: '',
    price: '',
  });

  const liveNow = useLiveNow(30_000);
  const orders = data?.orders ?? [];
  const metrics = useMemo(() => computeOrderMetrics(orders), [orders]);
  const messageUnread = data?.messageUnread ?? {};
  const messageTotal = orders.reduce(
    (total, order) => total + (readOverrides[order.code] ? 0 : messageUnread[order.code] ?? 0),
    0,
  );
  const proofByCode = useMemo<Record<string, ProofStatus>>(
    () => ({ ...(data?.proofStatus ?? {}), ...proofOverrides }),
    [data?.proofStatus, proofOverrides],
  );
  const proofAttention = useMemo(
    () =>
      orders.reduce((total, order) => {
        if (order.status === 'selesai' || order.status === 'batal') return total;
        const status = proofByCode[order.code];
        return total + (status === 'menunggu' || status === 'revisi' ? 1 : 0);
      }, 0),
    [orders, proofByCode],
  );
  const qcStats = useMemo(() => qcMetrics(orders), [orders]);
  const designStats = useMemo(() => workflowMetrics(orders), [orders]);

  useEffect(() => {
    if (!activeOrder) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveOrder(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeOrder]);

  const openEditor = (order: Order) => {
    setActiveOrder(order);
    setEditStatus(order.status);
    setEditPaid(order.paid);
    setEditPrice(order.price != null ? String(order.price) : '');
    setEditDeadline(deadlineInputValue(order.deadline_at));
    setEditNote(order.admin_note || '');
    setEditOrderType(order.order_type || 'ONLINE');
    setEditFileStatus(order.file_status || (order.file_link ? 'link_dikirim' : 'belum_ada'));
    setEditSpecSummary(order.spec_summary || '');
      setEditPriority((order.priority as 'normal' | 'urgent') || 'normal');
  };

  /** Hitungan live untuk pita fokus: terlambat dan yang mendekati tenggat. */
  /** Ringkasan kesiapan produksi untuk strip di bawah KPI. */
  const checklistWatch = useMemo(() => {
    let active = 0;
    let doneTasks = 0;
    let totalTasks = 0;
    let completeOrders = 0;
    let missingChecklist = 0;
    for (const order of orders) {
      if (order.status === 'selesai' || order.status === 'batal') continue;
      active += 1;
      const progress = productionProgress(order.production_tasks);
      doneTasks += progress.done;
      totalTasks += progress.total;
      if (progress.total === 0) missingChecklist += 1;
      else if (progress.complete) completeOrders += 1;
    }
    return {
      active,
      doneTasks,
      totalTasks,
      completeOrders,
      missingChecklist,
      percent: totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100),
    };
  }, [orders]);

  const deadlineWatch = useMemo(() => {
    let overdue = 0;
    let soon = 0;
    for (const order of orders) {
      const info = deadlineBadgeInfo(order.deadline_at, order.status, liveNow);
      if (!info) continue;
      if (info.tone === 'overdue') overdue += 1;
      else if (info.tone === 'soon') soon += 1;
    }
    return { overdue, soon, total: overdue + soon };
  }, [orders, liveNow]);

  const editDeadlineIso = deadlineInputToIso(editDeadline);
  const editDeadlineInfo = editDeadlineIso
    ? deadlineBadgeInfo(editDeadlineIso, editStatus, liveNow)
    : null;

  const searchedOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'unpaid' && (o.paid || o.status === 'batal')) return false;
      if (filter === 'overdue' || filter === 'soon') {
        const info = deadlineBadgeInfo(o.deadline_at, o.status, liveNow);
        if (!info || info.tone !== filter) return false;
      }
      if (filter === 'cancel' && !o.cancel_requested_at) return false;
      const unread = readOverrides[o.code] ? 0 : messageUnread[o.code] ?? 0;
      if (filter === 'messages' && unread === 0) return false;
      if (filter === 'proofs') {
        if (o.status === 'selesai' || o.status === 'batal') return false;
        const proofStatus = proofByCode[o.code];
        if (proofStatus !== 'menunggu' && proofStatus !== 'revisi') return false;
      }
      if (filter === 'checklist') {
        if (o.status === 'selesai' || o.status === 'batal') return false;
        const progress = productionProgress(o.production_tasks);
        if (progress.total > 0 && progress.complete) return false;
      }
      if (filter === 'qc') {
        if (o.status === 'selesai' || o.status === 'batal') return false;
        if (o.qc?.status !== 'rework') return false;
      }
      if (filter === 'design') {
        if (o.status === 'selesai' || o.status === 'batal') return false;
        if (o.workflow.design_stage !== 'verifikasi' && o.workflow.design_stage !== 'revisi') return false;
      }
      if (serviceFilter !== 'semua' && o.service_label !== serviceFilter) return false;
      if (picFilter !== 'semua' && ((o.workflow?.designer ?? '').trim() || 'Belum ada PIC') !== picFilter) return false;
      if (orderTypeFilter !== 'all' && (o.order_type || 'ONLINE') !== orderTypeFilter) return false;
      if (fileStatusFilter !== 'all' && (o.file_status || (o.file_link ? 'link_dikirim' : 'belum_ada')) !== fileStatusFilter) return false;
      if (priorityFilter !== 'all' && (o.priority || 'normal') !== priorityFilter) return false;
      if (paymentStatusFilter !== 'all') {
        const paymentBucket = o.paid
          ? 'lunas'
          : o.payment_status === 'pending_review'
            ? 'pending_review'
            : o.payment_status === 'rejected'
              ? 'rejected'
              : 'belum_bayar';
        if (paymentBucket !== paymentStatusFilter) return false;
      }
      if (
        filter !== 'all' &&
        filter !== 'unpaid' &&
        filter !== 'overdue' &&
        filter !== 'soon' &&
        filter !== 'cancel' &&
        filter !== 'messages' &&
        filter !== 'proofs' &&
        filter !== 'checklist' &&
        filter !== 'qc' &&
        filter !== 'design' &&
        o.status !== filter
      ) {
        return false;
      }
      if (q) {
        const hay = `${o.code} ${o.name} ${o.wa} ${o.service_label} ${o.brief} ${o.workflow.designer} ${o.workflow.spk_no} ${o.order_type || ''} ${o.file_status || ''} ${o.spec_summary || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, filter, query, messageUnread, readOverrides, proofByCode, liveNow, serviceFilter, picFilter, orderTypeFilter, fileStatusFilter, priorityFilter, paymentStatusFilter]);

  const filteredOrders = useMemo(
    () => filterByDateRange(searchedOrders, dateFrom, dateTo, (order) => order.created_at),
    [searchedOrders, dateFrom, dateTo],
  );

  const papanProduksi = useMemo(() => {
    const items = filteredOrders.map((order) => ({ order, item: itemPapanDariOrder(order) }));
    const byCode = new Map(items.map(({ order }) => [order.code, order]));
    const grouped = kelompokkanPerTahap(items.map(({ item }) => item));
    const now = new Date(liveNow);
    const columns = {} as Record<BoardStage, Order[]>;
    const terlambat = {} as Record<BoardStage, number>;
    for (const stage of BOARD_STAGES) {
      const stageItems = grouped[stage] ?? [];
      columns[stage] = stageItems
        .map((item) => byCode.get(item.code))
        .filter((order): order is Order => Boolean(order));
      terlambat[stage] = hitungTerlambat(stageItems, now);
    }
    return { columns, terlambat };
  }, [filteredOrders, liveNow]);

  const dateInvalid = dateQuery.trim().length > 0 && !parseQuickDate(dateQuery);
  const serviceOptions = useMemo(
    () => [...new Set(orders.map((order) => order.service_label))].sort((a, b) => a.localeCompare(b, 'id')),
    [orders],
  );
  const picOptions = useMemo(
    () => [...new Set(orders.map((order) => (order.workflow?.designer ?? '').trim() || 'Belum ada PIC'))].sort((a, b) => a.localeCompare(b, 'id')),
    [orders],
  );

  const bottleneck = useMemo(
    () => detectProductionBottleneck(orders.map((order) => order.status)),
    [orders],
  );

  const handleCopyDailyReport = async () => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const newOrders = orders.filter((order) => order.created_at.slice(0, 10) === todayKey).length;
    const completedOrders = orders.filter((order) => order.status === 'selesai').length;
    const paidRevenue = orders
      .filter((order) => order.paid && order.status !== 'batal')
      .reduce((sum, order) => sum + (order.price ?? 0), 0);
    const unpaidBalance = orders
      .filter((order) => !order.paid && order.status !== 'batal')
      .reduce((sum, order) => sum + (order.price ?? 0), 0);
    const report = buildDailyOwnerReport({
      dateLabel: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }),
      newOrders,
      completedOrders,
      paidRevenue,
      unpaidBalance,
      overdueCount: deadlineWatch.overdue,
    });
    const res = await copyText(report);
    if (res.ok) {
      showToast('Laporan harian WA disalin.', 'success');
    } else {
      showToast(copyFailureMessage('laporan harian', res), 'error');
    }
  };

  const applyDateQuery = (value: string) => {
    setDateQuery(value);
    setDatePreset('');
    if (!value.trim()) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const key = parseQuickDate(value);
    if (key) {
      setDateFrom(key);
      setDateTo(key);
    }
  };

  const applyDatePreset = (preset: DatePreset) => {
    const range = presetRange(preset);
    setDatePreset(preset);
    setDateQuery('');
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const clearDateFilter = () => {
    setDateQuery('');
    setDatePreset('');
    setDateFrom('');
    setDateTo('');
  };

  const exportOrders = useMemo(
    () => filterByDateRange(filteredOrders, exportFrom, exportTo, (order) => order.created_at),
    [filteredOrders, exportFrom, exportTo],
  );

  const handleExportOrders = () => {
    const columns: CsvColumn<Order>[] = [
      { header: 'Kode', value: (o) => o.code },
      { header: 'Tanggal Masuk', value: (o) => tanggalJam(o.created_at) },
      { header: 'Pemesan', value: (o) => o.name },
      { header: 'WhatsApp', value: (o) => o.wa },
      { header: 'Layanan', value: (o) => o.service_label },
      { header: 'Jumlah (pcs)', value: (o) => o.qty },
      { header: 'Lebar (cm)', value: (o) => o.width_cm },
      { header: 'Tinggi (cm)', value: (o) => o.height_cm },
      { header: 'Status Produksi', value: (o) => STATUS_META[o.status].label },
      { header: 'Status Pembayaran', value: (o) => (o.paid ? 'Lunas' : o.payment_status) },
      { header: 'Total (Rp)', value: (o) => o.price },
      { header: 'Promo', value: (o) => o.promo_code },
      { header: 'Diskon (Rp)', value: (o) => o.discount_amount },
      { header: 'Tenggat', value: (o) => (o.deadline_at ? tanggalJam(o.deadline_at) : '') },
      {
        header: 'Checklist Produksi',
        value: (o) => {
          const progress = productionProgress(o.production_tasks);
          return progress.total > 0 ? `${progress.done}/${progress.total} (${progress.percent}%)` : '';
        },
      },
      { header: 'Catatan Admin', value: (o) => o.admin_note },
      { header: 'Link File', value: (o) => o.file_link },
    ];
    const stamp =
      exportFrom || exportTo
        ? `${exportFrom || 'awal'}-sd-${exportTo || 'akhir'}`
        : csvDateStamp();
    downloadCsv(`intorma-pesanan-${stamp}.csv`, buildCsv(exportOrders, columns));
    showToast(`Laporan ${exportOrders.length} pesanan diunduh.`, 'success');
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setSavingOrder(true);
    try {
      await api.adminUpdateOrder(activeOrder.code, {
        status: editStatus,
        paid: editPaid,
        price: editPrice === '' ? null : Number(editPrice),
        admin_note: editNote,
        deadline_at: editDeadlineIso,
        order_type: editOrderType,
        file_status: editFileStatus,
        spec_summary: editSpecSummary,
        priority: editPriority,
        forceStatus: true,
      });
      showToast(`Pesanan ${activeOrder.code} diperbarui.`, 'success');
      setActiveOrder(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui pesanan.', 'error');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const serviceId = newOrder.serviceId || (data?.services?.[0]?.id ?? 'lain');
      const res = await api.adminCreateOrder({
        name: newOrder.name.trim(),
        wa: newOrder.wa.trim(),
        serviceId,
        brief: newOrder.brief.trim(),
        fileLink: newOrder.fileLink.trim() || undefined,
        orderType: newOrder.orderType,
        fileStatus: newOrder.fileStatus,
        specSummary: newOrder.specSummary.trim(),
        deadlineAt: newOrder.deadlineAt ? new Date(newOrder.deadlineAt).toISOString() : null,
        price: newOrder.price === '' ? null : Number(newOrder.price),
      });
      showToast(`Order ${res.order.code} dibuat.`, 'success');
      setShowCreate(false);
      setNewOrder({
        name: '', wa: '', serviceId: '', brief: '', fileLink: '',
        orderType: 'OFFLINE_STORE', fileStatus: 'belum_ada', specSummary: '', deadlineAt: '', price: '',
      });
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat order.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicateOrder = (order: Order) => {
    setNewOrder({
      name: order.name,
      wa: order.wa,
      serviceId: order.service_id,
      brief: order.brief ?? '',
      fileLink: order.file_link ?? '',
      orderType: (order.order_type as any) || 'OFFLINE_STORE',
      fileStatus: (order.file_status as any) || 'belum_ada',
      specSummary: order.spec_summary ?? '',
      deadlineAt: order.deadline_at ? new Date(order.deadline_at).toISOString().slice(0,16) : '',
      price: order.price != null ? String(order.price) : '',
    });
    setShowCreate(true);
  };

  const handleNotifyCustomer = async (order: Order) => {
    try {
      await api.adminUpdateOrder(order.code, { customer_notified: true });
      showToast(order.code + ': pelanggan ditandai sudah diberitahu.', 'success');
      await reload();
      setActiveOrder(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menandai notifikasi.', 'error');
    }
  };

  const handleQuickStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await api.adminUpdateOrder(order.code, { status: nextStatus, forceStatus: true });
      showToast(`${order.code} → ${STATUS_META[nextStatus].short}`, 'success');
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  const handleResolveCancellation = async (action: 'approve' | 'reject') => {
    if (!activeOrder) return;
    setCancelSaving(action);
    try {
      const res = await api.adminResolveCancellation(activeOrder.code, action);
      showToast(
        action === 'approve'
          ? `Pesanan ${activeOrder.code} dibatalkan.`
          : `Permintaan pembatalan ${activeOrder.code} ditolak.`,
        'success',
      );
      setActiveOrder(res.order);
      setEditStatus(res.order.status);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal meninjau pembatalan.', 'error');
    } finally {
      setCancelSaving('');
    }
  };

  const handleBulkAction = async (payload: { status?: OrderStatus; paid?: boolean }) => {
    if (selectedCodes.length === 0) return;
    try {
      await api.adminBulkOrders(selectedCodes, payload);
      showToast(`${selectedCodes.length} pesanan diperbarui.`, 'success');
      setSelectedCodes([]);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui massal.', 'error');
    }
  };

  const handleDeleteOrder = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.adminDeleteOrder(deleteTarget.code);
      showToast(`Pesanan ${deleteTarget.code} dihapus.`, 'success');
      if (activeOrder?.code === deleteTarget.code) setActiveOrder(null);
      setDeleteTarget(null);
      await reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus pesanan.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleCopySpec = async (order: Order) => {
    const text = [
      `${order.code} — ${order.service_label}`,
      `Pemesan: ${order.name} (+${order.wa})`,
      order.snapshot?.summary || '',
      order.brief ? `Brief: ${order.brief}` : '',
      order.price != null ? `Total: ${rupiah(order.price)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    // Dulu `catch {}`: bila browser menolak clipboard, tombol tidak melakukan
    // apa pun dan pengguna tidak diberi tahu bahwa salinnya gagal.
    const result = await copyText(text);
    if (result.ok) {
      showToast('Spesifikasi produksi disalin.', 'success');
    } else {
      showToast(copyFailureMessage('spesifikasi produksi', result), 'error');
    }
  };

  const toggleSelect = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const filterTabs: Array<{ key: OrderFilter; label: string }> = [
    { key: 'all', label: 'Semua' },
    { key: 'menunggu', label: 'Menunggu' },
    { key: 'dikerjakan', label: 'Dikerjakan' },
    { key: 'revisi', label: 'Revisi' },
    { key: 'selesai', label: 'Selesai' },
    { key: 'unpaid', label: 'Belum Lunas' },
    { key: 'overdue', label: 'Terlambat' },
    { key: 'soon', label: 'Segera' },
    { key: 'cancel', label: 'Minta Batal' },
    { key: 'checklist', label: 'Checklist' },
    { key: 'messages', label: messageTotal > 0 ? `Pesan Baru (${messageTotal})` : 'Pesan Baru' },
    { key: 'proofs', label: proofAttention > 0 ? `Proof Desain (${proofAttention})` : 'Proof Desain' },
    { key: 'qc', label: qcStats.rework > 0 ? `QC Rework (${qcStats.rework})` : 'QC Rework' },
    { key: 'design', label: designStats.verifikasi + designStats.revisi > 0 ? `Desain (${designStats.verifikasi + designStats.revisi})` : 'Desain' },
  ];

  return (
    <AdminShell
      active="orders"
      title="Pesanan & Produksi"
      actions={
        <div className="flex shrink-0 items-center justify-end gap-1.5">
          <Button size="sm" onClick={() => setShowCreate(true)} className="h-8 min-h-8 whitespace-nowrap px-2.5 py-0 text-xs">
            <Plus className="size-3.5" />
            <span className="hidden sm:inline">Order Manual</span>
            <span className="sm:hidden">Baru</span>
          </Button>
          <div className="flex h-8 shrink-0 items-center gap-0.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Tampilan tabel"
              title="Tampilan tabel"
              aria-pressed={viewMode === 'table'}
              className={`comfort-target relative inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 text-xs font-medium cursor-pointer transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] sm:px-2.5 ${
                viewMode === 'table'
                  ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                  : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              <Table2 className="size-3.5" />
              <span className="hidden sm:inline">Tabel</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              aria-label="Tampilan papan produksi"
              title="Tampilan papan produksi"
              aria-pressed={viewMode === 'board'}
              className={`comfort-target relative inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 text-xs font-medium cursor-pointer transition-colors before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] sm:px-2.5 ${
                viewMode === 'board'
                  ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                  : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              <Columns3 className="size-3.5" />
              <span className="hidden 2xl:inline">Papan Produksi</span>
              <span className="hidden sm:inline 2xl:hidden">Papan</span>
            </button>
          </div>
        </div>
      }
    >
      {loading && !data ? (
        <LoadingSkeleton rows={6} />
      ) : error ? (
        <ErrorState description={error} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          {/* Operational KPIs */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] sm:grid-cols-4">
            <div className="bg-[var(--v2-bg-base)] p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-[var(--v2-text-muted)]">Total Pesanan</p>
              <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums">
                <AnimatedNumber value={metrics.total} />
              </p>
            </div>
            <div className="bg-[var(--v2-bg-base)] p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-[var(--v2-text-muted)]">Menunggu Konfirmasi</p>
              <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">
                <AnimatedNumber value={metrics.waitingCount} />
              </p>
            </div>
            <div className="bg-[var(--v2-bg-base)] p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-[var(--v2-text-muted)]">Sedang Dikerjakan</p>
              <p className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[var(--v2-text-accent)]">
                <AnimatedNumber value={metrics.activeCount} />
              </p>
            </div>
            <div className="bg-[var(--v2-bg-base)] p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-[var(--v2-text-muted)]">Omzet Lunas</p>
              <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums truncate">
                <AnimatedRupiah value={metrics.revenue} />
              </p>
            </div>
          </div>

          {/* Bottleneck Produksi & Laporan Harian WA */}
          <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--v2-text-muted)]">
                Beban antrean
              </span>
              <span className="font-medium text-[var(--v2-text-base)]">
                {bottleneck.totalActive} aktif
                {bottleneck.bottleneckStage ? ` · terpadat: ${bottleneck.bottleneckStage}` : ''}
              </span>
              {bottleneck.revisionRatioPercent > 0 && (
                <span className="font-mono text-[11px] text-[var(--v2-warning-fg)]">
                  revisi {bottleneck.revisionRatioPercent}%
                </span>
              )}
              {bottleneck.overloaded && (
                <span className="rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--v2-danger-fg)]">
                  Overload
                </span>
              )}
            </div>
            <Button variant="secondary" size="sm" onClick={() => void handleCopyDailyReport()}>
              <Copy aria-hidden="true" className="size-3.5" />
              <span>Salin Laporan WA</span>
            </Button>
          </div>

          {/* Pita fokus: membantu studio memprioritaskan pesanan yang mepet tenggat. */}
          {deadlineWatch.total > 0 && (
            <div className="detail-rise flex flex-col gap-3 rounded-lg border border-[var(--v2-warning-border)] bg-[var(--v2-warning-fg)]/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]">
                  <AlertTriangle aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className="live-dot text-[var(--v2-warning-fg)]" aria-hidden="true" />
                    Ada yang perlu ditengok
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                    {deadlineWatch.overdue > 0 && `${deadlineWatch.overdue} pesanan melewati tenggat`}
                    {deadlineWatch.overdue > 0 && deadlineWatch.soon > 0 && ' dan '}
                    {deadlineWatch.soon > 0 && `${deadlineWatch.soon} mendekati batas`}.
                    {' '}Buka filter untuk memprioritaskan produksi.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                {deadlineWatch.overdue > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('overdue')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--v2-danger-fg)] transition-colors hover:bg-[var(--v2-danger-bg)] cursor-pointer"
                  >
                    Terlambat · {deadlineWatch.overdue}
                  </button>
                )}
                {deadlineWatch.soon > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('soon')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-bg-base)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--v2-warning-fg)] transition-colors hover:bg-[var(--v2-warning-bg)] cursor-pointer"
                  >
                    Segera · {deadlineWatch.soon}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Kesiapan checklist produksi aktif. */}
          {checklistWatch.active > 0 && (
            <div className="detail-rise space-y-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-text-accent)]">
                    <ListChecks aria-hidden="true" className="size-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--v2-text-base)]">Kesiapan produksi</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                      {checklistWatch.completeOrders} pesanan checklist-nya lengkap
                      {checklistWatch.missingChecklist > 0 &&
                        ` · ${checklistWatch.missingChecklist} belum punya checklist`}
                      .
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xl font-semibold tabular-nums text-[var(--v2-text-base)]">
                    {checklistWatch.percent}%
                  </p>
                  <p className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                    {checklistWatch.doneTasks}/{checklistWatch.totalTasks} tahap
                  </p>
                </div>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={checklistWatch.percent}
                aria-label={`Kesiapan produksi ${checklistWatch.percent}%`}
              >
                <div
                  className={`h-full rounded-[2px] transition-[width] duration-500 ${
                    checklistWatch.percent === 100 ? 'bg-[var(--v2-success-fg)]' : 'bg-[var(--v2-bg-accent)]'
                  }`}
                  style={{ width: `${checklistWatch.percent}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--v2-border-base)] pt-2.5">
                <p className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                  Desain: {designStats.verifikasi} cek · {designStats.revisi} revisi · {designStats.siap} siap
                  {designStats.belumAdaDesainer > 0 && ` · ${designStats.belumAdaDesainer} tanpa PIC`}
                </p>
                <p className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                  QC: {qcStats.passed} lolos · {qcStats.rework} rework · {qcStats.pending} belum
                  {qcStats.checked > 0 && ` · ${qcStats.passRate}% pass`}
                </p>
                {qcStats.rework > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('qc')}
                    className="rounded-md border border-[var(--v2-danger-border)] bg-[var(--v2-bg-base)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--v2-danger-fg)] transition-colors hover:bg-[var(--v2-danger-bg)] cursor-pointer"
                  >
                    Tinjau {qcStats.rework} rework
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                  {checklistWatch.doneTasks} tahap selesai dari {checklistWatch.totalTasks}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {checklistWatch.missingChecklist > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilter('checklist')}
                      className="rounded-md border border-[var(--v2-border-base)] px-2 py-1 font-mono text-[10px] font-medium text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer"
                    >
                      Lengkapi checklist
                    </button>
                  )}
                  {checklistWatch.completeOrders > 0 && (
                    <span className="rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--v2-success-fg)]">
                      {checklistWatch.completeOrders} siap diserahkan
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto pb-1">
              {filterTabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key)}
                  className={`whitespace-nowrap shrink-0 rounded-[4px] border-[0.5px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    filter === t.key
                      ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-base)] hover:text-[var(--v2-text-base)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="min-w-0 space-y-2">
              {/*
                Sebelumnya delapan filter + pencarian dipaksa dalam satu baris
                flex tanpa wrap. Di 1296px (sidebar 240px) baris itu melebar
                ke 1342px dan mendorong seluruh halaman jadi 1626px. Grid yang
                membungkus membuat tiap kontrol menyusut/bertumpuk rapi.
              */}
              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
                <Input
                  value={dateQuery}
                  onChange={(e) => applyDateQuery(e.target.value)}
                  placeholder="Tanggal 051226"
                  aria-label="Filter tanggal, contoh 051226"
                  hasError={dateInvalid}
                  className="h-9 w-full min-w-0 font-mono text-xs"
                />
                <Select
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  aria-label="Filter layanan"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="semua">Semua item</option>
                  {serviceOptions.map((service) => (
                    <option key={service} value={service}>{service}</option>
                  ))}
                </Select>
                <Select
                  value={picFilter}
                  onChange={(e) => setPicFilter(e.target.value)}
                  aria-label="Filter desainer"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="semua">Semua PIC</option>
                  {picOptions.map((pic) => (
                    <option key={pic} value={pic}>{pic}</option>
                  ))}
                </Select>
                <Select
                  value={orderTypeFilter}
                  onChange={(e) => setOrderTypeFilter(e.target.value as any)}
                  aria-label="Filter sumber order"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="all">Semua sumber</option>
                  <option value="ONLINE">Online</option>
                  <option value="OFFLINE_STORE">Offline Toko</option>
                  <option value="OFFLINE_WHATSAPP">Offline WA</option>
                </Select>
                <Select
                  value={fileStatusFilter}
                  onChange={(e) => setFileStatusFilter(e.target.value as any)}
                  aria-label="Filter status file"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="all">Semua file</option>
                  <option value="belum_ada">File belum ada</option>
                  <option value="link_dikirim">Link dikirim</option>
                  <option value="upload_web">Upload web</option>
                  <option value="perlu_follow_up">Perlu follow-up</option>
                  <option value="siap_cetak">Siap cetak</option>
                </Select>
                <Select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as any)}
                  aria-label="Filter prioritas"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="all">Semua prioritas</option>
                  <option value="urgent">Urgent</option>
                  <option value="normal">Normal</option>
                </Select>
                <Select
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value as any)}
                  aria-label="Filter status pembayaran"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="all">Semua pembayaran</option>
                  <option value="lunas">Lunas</option>
                  <option value="belum_bayar">Belum bayar</option>
                  <option value="pending_review">Menunggu verifikasi</option>
                  <option value="rejected">Ditolak</option>
                </Select>
                <Select
                  value={datePreset}
                  onChange={(e) => {
                    const next = e.target.value as '' | DatePreset;
                    if (!next) clearDateFilter();
                    else applyDatePreset(next);
                  }}
                  aria-label="Pilih rentang tanggal cepat"
                  className="h-9 w-full min-w-0 text-xs"
                >
                  <option value="">Tanggal</option>
                  {DATE_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </Select>
                {(dateFrom || dateTo) && (
                  <button
                    type="button"
                    onClick={clearDateFilter}
                    className="col-span-2 inline-flex min-h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-[var(--v2-border-base)] px-2 py-1.5 text-[11px] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] sm:col-span-1"
                    title="Hapus filter tanggal"
                  >
                    <X className="size-3 shrink-0" />
                    <span className="truncate">{rangeLabel(dateFrom, dateTo)}</span>
                  </button>
                )}
              </div>
              <div className="relative w-full min-w-0 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--v2-text-muted)]" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari kode, nama, atau WA..."
                  className="pl-9 h-10 sm:h-9 w-full text-sm sm:text-xs"
                />
              </div>
            </div>
          </div>

          <ReportExportBar
            from={exportFrom}
            to={exportTo}
            count={exportOrders.length}
            onFromChange={setExportFrom}
            onToChange={setExportTo}
            onExport={handleExportOrders}
            label="Ekspor pesanan"
          />

          {/* Bulk Selection Toolbar */}
          {selectedCodes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-3.5 py-2.5 text-xs text-[var(--v2-info-fg)]">
              <span className="font-mono font-medium tabular-nums">
                {selectedCodes.length} pesanan dipilih
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => handleBulkAction({ paid: true })} className="h-8 min-h-8 px-2.5 py-0 text-xs">
                  Tandai Lunas
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleBulkAction({ status: 'dikerjakan' })}
                  className="h-8 min-h-8 px-2.5 py-0 text-xs"
                >
                  Dikerjakan
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleBulkAction({ status: 'selesai' })}
                  className="h-8 min-h-8 px-2.5 py-0 text-xs"
                >
                  Selesai
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedCodes([])} className="h-8 min-h-8 px-2.5 py-0 text-xs">
                  Batal
                </Button>
              </div>
            </div>
          )}

          {/* Table or Kanban Board */}
          {filteredOrders.length === 0 ? (
            <EmptyState
              title="Tidak ada pesanan pada filter ini"
              description="Ubah filter status atau kata kunci pencarian."
              actionLabel="Reset Filter"
              onAction={() => {
                setFilter('all');
                setQuery('');
              }}
            />
          ) : viewMode === 'table' ? (
            <>
              {/* Mobile Stacked Order Cards (OpenCode Console v2) */}
              <div className="space-y-2.5 md:hidden">
                <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-3.5 py-2.5 text-xs">
                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-2.5 font-medium text-[var(--v2-text-muted)]">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua pesanan"
                      checked={
                        filteredOrders.length > 0 &&
                        selectedCodes.length === filteredOrders.length
                      }
                      onChange={(e) =>
                        setSelectedCodes(
                          e.target.checked ? filteredOrders.map((o) => o.code) : [],
                        )
                      }
                    />
                    <span>Pilih semua</span>
                  </label>
                  <span className="font-mono tabular-nums text-[var(--v2-text-faint)]">
                    {filteredOrders.length} pesanan
                  </span>
                </div>

                {filteredOrders.map((o) => {
                  const sla = deadlineBadgeInfo(o.deadline_at, o.status, liveNow);
                  const isSelected = selectedCodes.includes(o.code);
                  return (
                    <article
                      key={o.code}
                      className={`space-y-3 rounded-[6px] border-[0.5px] p-4 transition-colors ${
                        isSelected
                          ? 'border-[var(--v2-border-focus)] bg-[var(--v2-info-bg)]/40'
                          : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]'
                      }`}
                    >
                      {/* Row 1: Checkbox + Code/Date | Status + Payment Pill */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${o.code}`}
                            checked={isSelected}
                            onChange={() => toggleSelect(o.code)}
                            className="mt-1 shrink-0"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openEditor(o)}
                              className="cursor-pointer font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)] hover:text-[var(--v2-text-accent)] hover:underline"
                            >
                              {o.code}
                            </button>
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                              {tanggal(o.created_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <StatusBadge status={o.status} compact />
                          <span
                            className={`inline-flex h-5 items-center rounded-[4px] border-[0.5px] px-1.5 font-mono text-[10px] font-medium ${
                              o.paid
                                ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                                : o.payment_status === 'pending_review'
                                  ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                                  : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
                            }`}
                          >
                            {o.paid
                              ? 'Lunas'
                              : o.payment_status === 'pending_review'
                                ? 'Cek Bukti'
                                : 'Belum Bayar'}
                          </span>
                        </div>
                      </div>

                      {/* Row 2: Service + Customer + Progress/SLA */}
                      <div className="space-y-1.5">
                        <p className="text-[14px] font-semibold leading-snug text-[var(--v2-text-base)]">
                          {o.service_label}
                        </p>
                        <p className="truncate text-xs text-[var(--v2-text-muted)]">
                          {o.name} · <span className="font-mono tabular-nums">+{String(o.wa).replace(/^\+/, '')}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <ChecklistMini tasks={o.production_tasks} />
                          {sla && (
                            <span
                              title={o.deadline_at ? `Tenggat ${tanggalJam(o.deadline_at)}` : undefined}
                              className={`whitespace-nowrap font-mono text-[11px] tabular-nums ${
                                sla.tone === 'overdue'
                                  ? 'text-[var(--v2-danger-fg)]'
                                  : sla.tone === 'soon'
                                    ? 'text-[var(--v2-warning-fg)]'
                                    : 'text-[var(--v2-text-faint)]'
                              }`}
                            >
                              {sla.label}
                            </span>
                          )}
                        </div>

                        {/* Secondary status tags (zero duplicates) */}
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <ProofOrderBadge
                            status={
                              o.status === 'selesai' || o.status === 'batal'
                                ? undefined
                                : proofByCode[o.code]
                            }
                          />
                          <QcOrderBadge qc={o.qc} status={o.status} />
                          <WorkflowOrderBadge workflow={o.workflow} status={o.status} />
                          {!readOverrides[o.code] && (messageUnread[o.code] ?? 0) > 0 && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-danger-fg)]">
                              <span className="live-dot" aria-hidden="true" />
                              {messageUnread[o.code]} pesan baru
                            </span>
                          )}
                          {o.priority === 'urgent' && (
                            <span className="mt-1 inline-flex h-5 items-center rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-1.5 font-mono text-[10px] font-medium text-[var(--v2-danger-fg)]">
                              Urgent
                            </span>
                          )}
                          {o.customer_notified_at && (
                            <span className="mt-1 oc-tag text-[10px]">Diberitahu</span>
                          )}
                          {o.cancel_requested_at && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-warning-fg)]">
                              <AlertTriangle aria-hidden="true" className="size-3" />
                              Minta batal
                            </span>
                          )}
                          {o.order_type && o.order_type !== 'ONLINE' && (
                            <span className="mt-1 oc-tag text-[10px] uppercase">
                              {o.order_type === 'OFFLINE_STORE' ? 'Toko' : 'WA'}
                            </span>
                          )}
                          {o.file_status &&
                            o.file_status !== 'link_dikirim' &&
                            o.file_status !== 'siap_cetak' && (
                              <span
                                className={`mt-1 inline-flex h-5 items-center rounded-[4px] border-[0.5px] px-1.5 font-mono text-[10px] ${
                                  o.file_status === 'belum_ada' || o.file_status === 'perlu_follow_up'
                                    ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
                                }`}
                              >
                                {({
                                  belum_ada: 'File belum ada',
                                  link_dikirim: 'Link file',
                                  upload_web: 'Upload web',
                                  perlu_follow_up: 'Perlu follow-up',
                                  siap_cetak: 'Siap cetak',
                                } as Record<string, string>)[o.file_status] || o.file_status}
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Row 3: Total + Comfortable Thumb Actions */}
                      <div className="flex items-center justify-between gap-3 border-t border-[var(--v2-border-muted)] pt-3">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                            Total
                          </p>
                          <p className="font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                            {o.price != null ? rupiah(o.price) : '-'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {o.file_link && (
                            <a
                              href={o.file_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Buka File Google Drive"
                              className="oc-btn oc-btn-neutral h-9 px-3 text-xs"
                            >
                              <ExternalLink aria-hidden="true" className="size-3.5" />
                              <span>Drive</span>
                            </a>
                          )}
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => openEditor(o)}
                            className="h-9 min-h-9 px-3.5 text-xs font-semibold"
                          >
                            Kelola
                          </Button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Multi-Column Table (OpenCode Console v2) */}
              <div className="hidden overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] md:block">
                <table className="w-full min-w-[820px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)]/60 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
                      <th className="w-10 px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua pesanan"
                          checked={
                            filteredOrders.length > 0 &&
                            selectedCodes.length === filteredOrders.length
                          }
                          onChange={(e) =>
                            setSelectedCodes(
                              e.target.checked ? filteredOrders.map((o) => o.code) : [],
                            )
                          }
                        />
                      </th>
                      <th className="px-3 py-2.5 font-medium whitespace-nowrap">Kode</th>
                      <th className="px-3 py-2.5 font-medium whitespace-nowrap">Pemesan</th>
                      <th className="px-3 py-2.5 font-medium whitespace-nowrap">Layanan</th>
                      <th className="px-3 py-2.5 font-medium whitespace-nowrap">Status</th>
                      <th className="px-3 py-2.5 font-medium whitespace-nowrap">Bayar</th>
                      <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">Total</th>
                      <th className="px-4 py-2.5 text-right font-medium whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--v2-border-muted)]">
                    {filteredOrders.map((o) => {
                      const sla = deadlineBadgeInfo(o.deadline_at, o.status, liveNow);
                      return (
                        <tr
                          key={o.code}
                          className="align-middle transition-colors hover:bg-[var(--v2-row-hover)]"
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${o.code}`}
                              checked={selectedCodes.includes(o.code)}
                              onChange={() => toggleSelect(o.code)}
                            />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditor(o)}
                              className="cursor-pointer font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)] transition-colors hover:text-[var(--v2-text-accent)] hover:underline"
                            >
                              {o.code}
                            </button>
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                              {tanggal(o.created_at)}
                            </p>
                            {!readOverrides[o.code] && (messageUnread[o.code] ?? 0) > 0 && (
                              <p className="mt-1 inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--v2-danger-fg)]">
                                <span className="live-dot" aria-hidden="true" />
                                {messageUnread[o.code]} pesan baru
                              </p>
                            )}
                          </td>
                          <td className="min-w-[140px] px-3 py-3 whitespace-nowrap">
                            <p className="truncate font-medium text-[var(--v2-text-base)]">{o.name}</p>
                            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                              +{String(o.wa).replace(/^\+/, '')}
                            </p>
                          </td>
                          <td className="min-w-[180px] px-3 py-3">
                            <p className="font-medium leading-5 text-[var(--v2-text-base)]">
                              {o.service_label}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              <ChecklistMini tasks={o.production_tasks} />
                              {sla && (
                                <span
                                  title={o.deadline_at ? `Tenggat ${tanggalJam(o.deadline_at)}` : undefined}
                                  className={`whitespace-nowrap font-mono text-[11px] tabular-nums ${
                                    sla.tone === 'overdue'
                                      ? 'text-[var(--v2-danger-fg)]'
                                      : sla.tone === 'soon'
                                        ? 'text-[var(--v2-warning-fg)]'
                                        : 'text-[var(--v2-text-faint)]'
                                  }`}
                                >
                                  {sla.label}
                                </span>
                              )}
                            </div>
                            {(o.order_type && o.order_type !== 'ONLINE') ||
                            (o.file_status &&
                              (o.file_status === 'belum_ada' || o.file_status === 'perlu_follow_up')) ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {o.order_type && o.order_type !== 'ONLINE' && (
                                  <span className="oc-tag text-[9px] uppercase">
                                    {o.order_type === 'OFFLINE_STORE' ? 'Toko' : 'WA'}
                                  </span>
                                )}
                                {o.file_status &&
                                  (o.file_status === 'belum_ada' || o.file_status === 'perlu_follow_up') && (
                                    <span className="inline-flex h-5 items-center rounded-[4px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-1.5 font-mono text-[9px] font-medium text-[var(--v2-warning-fg)]">
                                      {o.file_status === 'belum_ada' ? 'File belum ada' : 'Perlu follow-up'}
                                    </span>
                                  )}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col items-start gap-1">
                              <StatusBadge status={o.status} compact />
                              <QcOrderBadge qc={o.qc} status={o.status} />
                              <WorkflowOrderBadge workflow={o.workflow} status={o.status} />
                              <ProofOrderBadge
                                status={
                                  o.status === 'selesai' || o.status === 'batal'
                                    ? undefined
                                    : proofByCode[o.code]
                                }
                              />
                              {o.cancel_requested_at && (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10px] text-[var(--v2-warning-fg)]">
                                  <AlertTriangle aria-hidden="true" className="size-3" />
                                  Minta batal
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs whitespace-nowrap">
                            <span
                              className={`inline-flex h-5 items-center rounded-[4px] border-[0.5px] px-1.5 font-mono text-[10px] font-medium ${
                                o.paid
                                  ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]'
                                  : o.payment_status === 'pending_review'
                                    ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]'
                                    : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]'
                              }`}
                            >
                              {o.paid
                                ? 'Lunas'
                                : o.payment_status === 'pending_review'
                                  ? 'Cek Bukti'
                                  : 'Belum Bayar'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap text-[var(--v2-text-base)]">
                            {o.price != null ? rupiah(o.price) : '-'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {o.file_link ? (
                                <a
                                  href={o.file_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Buka File Google Drive Pelanggan"
                                  className="oc-btn oc-btn-neutral h-8 px-2.5 text-xs"
                                >
                                  <ExternalLink className="size-3.5" />
                                  <span>Drive</span>
                                </a>
                              ) : (
                                <span className="pr-1 font-mono text-[11px] text-[var(--v2-text-faint)]">
                                  —
                                </span>
                              )}
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openEditor(o)}
                                className="h-8 min-h-8 px-2.5 py-0 text-xs"
                              >
                                Kelola
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            /* Production Kanban Board (OpenCode Console v2 Hairline Grid) */
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] md:grid-cols-2 xl:grid-cols-4">
              {BOARD_STAGES.map((colStatus) => {
                const colOrders = papanProduksi.columns[colStatus];
                const colTerlambat = papanProduksi.terlambat[colStatus];
                return (
                  <div
                    key={colStatus}
                    className="space-y-3 bg-[var(--v2-bg-deep)]/60 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <StatusBadge status={colStatus} compact />
                      <span className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-[var(--v2-text-faint)]">
                        {colTerlambat > 0 && (
                          <span
                            title={`${colTerlambat} pesanan melewati tenggat`}
                            className="inline-flex items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--v2-danger-fg)]"
                          >
                            <AlertTriangle aria-hidden="true" className="size-3" />
                            {colTerlambat} terlambat
                          </span>
                        )}
                        {colOrders.length}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {colOrders.map((o) => {
                        const sla = deadlineBadgeInfo(o.deadline_at, o.status, liveNow);
                        return (
                        <div
                          key={o.code}
                          className="space-y-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-3.5 transition-colors hover:border-[var(--v2-border-strong)]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openEditor(o)}
                              className="font-mono text-xs font-semibold text-[var(--v2-text-accent)] hover:underline cursor-pointer"
                            >
                              {o.code}
                            </button>
                            <span className="font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
                              {o.price != null ? rupiah(o.price) : '-'}
                            </span>
                          </div>
                          {(o.priority === 'urgent' || sla) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {o.priority === 'urgent' && (
                                <span className="inline-flex items-center rounded-full bg-[var(--v2-danger-fg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--v2-text-inverse)]">
                                  Urgent
                                </span>
                              )}
                              {sla && (
                                <span
                                  title={o.deadline_at ? `Tenggat ${tanggalJam(o.deadline_at)}` : undefined}
                                  className={`font-mono text-[10px] ${
                                    sla.tone === 'overdue'
                                      ? 'text-[var(--v2-danger-fg)]'
                                      : sla.tone === 'soon'
                                        ? 'text-[var(--v2-warning-fg)]'
                                        : 'text-[var(--v2-text-muted)]'
                                  }`}
                                >
                                  {sla.label}
                                </span>
                              )}
                            </div>
                          )}
                          <div>
                            <CustomerNameBadge name={o.name} wa={o.wa} />
                            <ProofOrderBadge status={o.status === 'selesai' || o.status === 'batal' ? undefined : proofByCode[o.code]} />
                            <QcOrderBadge qc={o.qc} status={o.status} />
                            <WorkflowOrderBadge workflow={o.workflow} status={o.status} />
 <p className="text-sm font-semibold">{o.service_label}</p>
                            <ChecklistMini tasks={o.production_tasks} />
                            <p className="text-xs text-[var(--v2-text-muted)]">{o.name}</p>
                          </div>
                          <div className="flex items-center justify-between border-t border-[var(--v2-border-base)] pt-2">
                            <span className="font-mono text-[11px] text-[var(--v2-text-muted)]">
                              {o.paid ? 'Lunas' : 'Belum bayar'}
                            </span>
                            <div className="flex gap-1">
                              {colStatus !== 'selesai' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickStatus(
                                      o,
                                      colStatus === 'menunggu' ? 'dikerjakan' : 'selesai',
                                    )
                                  }
                                  className="rounded-md border border-[var(--v2-border-base)] px-2 py-0.5 text-[11px] font-medium hover:bg-[var(--v2-bg-layer-02)] cursor-pointer transition-colors"
                                >
                                  {colStatus === 'menunggu' ? 'Kerjakan' : 'Selesai'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        );
                      })}
                      {colOrders.length === 0 && (
                        <p className="py-6 text-center text-xs text-[var(--v2-text-muted)]">Kosong</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-create-order-title"
          onClick={(e) => { if (e.target === e.currentTarget) setShowCreate(false); }}
        >
          <div className="w-full max-w-2xl overflow-y-auto border-l border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-5 sm:p-6 shadow-[var(--v2-elevation-floating)] animate-fade-in-up">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">Order Manual / Offline</p>
                <h2 id="drawer-create-order-title" className="text-lg font-semibold tracking-tight">Buat Pesanan Baru</h2>
                <p className="mt-1 text-xs text-[var(--v2-text-muted)]">Untuk order WhatsApp / datang ke toko. Tetap masuk ke alur tracking yang sama.</p>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} aria-label="Tutup drawer buat order" className="comfort-target rounded-md p-2 size-5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer">
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="new-order-type" label="Sumber Order">
                  <Select id="new-order-type" value={newOrder.orderType} onChange={(e) => setNewOrder((p) => ({ ...p, orderType: e.target.value }))} options={[
                    { value: 'OFFLINE_STORE', label: 'Offline (datang ke toko)' },
                    { value: 'OFFLINE_WHATSAPP', label: 'Offline (WhatsApp)' },
                    { value: 'ONLINE', label: 'Online (web)' },
                  ]} />
                </FormField>
                <FormField id="new-service" label="Layanan">
                  <Select id="new-service" value={newOrder.serviceId} onChange={(e) => setNewOrder((p) => ({ ...p, serviceId: e.target.value }))} options={[
                    { value: '', label: 'Pilih layanan...' },
                    ...(data?.services ?? []).map((s) => ({ value: s.id, label: s.name })),
                  ]} />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="new-name" label="Nama Pelanggan">
                  <Input id="new-name" value={newOrder.name} onChange={(e) => setNewOrder((p) => ({ ...p, name: e.target.value }))} placeholder="Nama pelanggan" required />
                </FormField>
                <FormField id="new-wa" label="WhatsApp">
                  <Input id="new-wa" value={newOrder.wa} onChange={(e) => setNewOrder((p) => ({ ...p, wa: e.target.value }))} placeholder="08..." required />
                </FormField>
              </div>

              <FormField id="new-brief" label="Brief / Catatan Order">
                <Textarea id="new-brief" value={newOrder.brief} onChange={(e) => setNewOrder((p) => ({ ...p, brief: e.target.value }))} placeholder="Contoh: banner toko ukuran 3x1m, minta desain simple..." required />
              </FormField>

              <FormField id="new-spec" label="Ringkasan Spesifikasi / SPK">
                <Textarea id="new-spec" value={newOrder.specSummary} onChange={(e) => setNewOrder((p) => ({ ...p, specSummary: e.target.value }))} placeholder="Ukuran, bahan, finishing, jumlah, catatan produksi..." />
              </FormField>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="new-file-status" label="Status File">
                  <Select id="new-file-status" value={newOrder.fileStatus} onChange={(e) => setNewOrder((p) => ({ ...p, fileStatus: e.target.value }))} options={[
                    { value: 'belum_ada', label: 'Belum ada file' },
                    { value: 'link_dikirim', label: 'Link dikirim' },
                    { value: 'upload_web', label: 'Upload web' },
                    { value: 'perlu_follow_up', label: 'Perlu follow-up' },
                    { value: 'siap_cetak', label: 'Siap cetak' },
                  ]} />
                </FormField>
                <FormField id="new-file-link" label="Link File (opsional)">
                  <Input id="new-file-link" value={newOrder.fileLink} onChange={(e) => setNewOrder((p) => ({ ...p, fileLink: e.target.value }))} placeholder="https://drive.google.com/..." />
                </FormField>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormField id="new-deadline" label="Deadline (opsional)">
                  <DateTimePicker id="new-deadline" value={newOrder.deadlineAt} onChange={(v) => setNewOrder((p) => ({ ...p, deadlineAt: v }))} />
                </FormField>
                <FormField id="new-price" label="Harga Kesepakatan (opsional)">
                  <Input id="new-price" type="number" min="0" value={newOrder.price} onChange={(e) => setNewOrder((p) => ({ ...p, price: e.target.value }))} placeholder="contoh: 150000" />
                </FormField>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--v2-border-base)] pt-4">
                <Button type="button" variant="secondary" size="md" comfort-target onClick={() => setShowCreate(false)}>Batal</Button>
                <Button type="submit" size="md" loading={creating}>
                  <Check className="size-4" />
                  <span>Buat Order</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-over Order Editor Drawer */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-order-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveOrder(null);
          }}
        >
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] shadow-[var(--v2-elevation-floating)]">
            {/* Ringkasan + aksi utama selalu terlihat tanpa menggulir */}
            <div className="sticky top-0 z-10 border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]/95 px-4 py-3.5 backdrop-blur sm:px-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="drawer-order-title" className="font-mono text-lg font-semibold">
                      {activeOrder.code}
                    </h2>
                    <StatusBadge status={activeOrder.status} compact />
                  </div>
                  <p className="mt-0.5 truncate text-sm text-[var(--v2-text-muted)]">
                    {activeOrder.service_label} · {activeOrder.name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--v2-text-muted)]">
                    <span>{activeOrder.price != null ? rupiah(activeOrder.price) : 'Harga belum diisi'}</span>
                    <span>{activeOrder.paid ? 'Sudah dibayar' : 'Belum dibayar'}</span>
                    <span>Masuk {tanggal(activeOrder.created_at)}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveOrder(null)}
                  aria-label="Tutup drawer pesanan aktif"
                  className="comfort-target rounded-md p-2 size-5 text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)] cursor-pointer"
                >
                  <X className="size-5" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Button type="submit" form="order-edit-form" size="md" loading={savingOrder}>
                  <Check className="size-4" />
                  <span>Simpan</span>
                </Button>
                <a
                  href={waHref(
                    activeOrder.wa,
                    STATUS_META[editStatus].wa(activeOrder.code, activeOrder.name),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="comfort-target inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                >
                  <span>Chat WA</span>
                  <ExternalLink className="size-4" />
                </a>
                <AppLink
                  href={`/nota/${activeOrder.code}`}
                  className="comfort-target inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 text-xs font-medium transition-colors hover:bg-[var(--v2-bg-layer-02)]"
                >
                  <Receipt className="size-4" />
                  <span>Nota</span>
                </AppLink>
              </div>
            </div>

            <div key={activeOrder.code} className="space-y-5 p-4 pb-10 sm:p-6">
              {/* Permintaan pembatalan dari pelanggan */}
              {activeOrder.cancel_requested_at && (
                <div className="rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-warning-fg)]/[0.08] p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--v2-warning-fg)]" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--v2-warning-fg)]">
                        Pelanggan meminta pembatalan
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--v2-warning-fg)]">
                        Diajukan {tanggalJam(activeOrder.cancel_requested_at)}
                      </p>
                    </div>
                  </div>
                  <p className="whitespace-pre-line rounded-md border border-[var(--v2-warning-border)] bg-[var(--v2-bg-base)] p-3 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                    {activeOrder.cancel_reason || 'Tanpa alasan tertulis.'}
                  </p>
                  {activeOrder.paid && (
                    <p className="text-[11px] leading-relaxed text-[var(--v2-warning-fg)]">
                      Pesanan sudah lunas. Siapkan pengembalian dana atau kredit produksi sebelum menyetujui pembatalan.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={cancelSaving === 'reject'}
                      disabled={Boolean(cancelSaving)}
                      onClick={() => handleResolveCancellation('reject')}
                    >
                      <X className="size-3.5" />
                      <span>Tolak Permintaan</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      loading={cancelSaving === 'approve'}
                      disabled={Boolean(cancelSaving)}
                      onClick={() => handleResolveCancellation('approve')}
                    >
                      <Check className="size-3.5" />
                      <span>Setujui &amp; Batalkan Pesanan</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* Hal yang paling sering diubah: status, harga, tenggat, pembayaran */}
              <section
                aria-labelledby="atur-pesanan-title"
                className="rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)]"
              >
                <div className="border-b border-[var(--v2-border-base)] px-4 py-3">
                  <h3 id="atur-pesanan-title" className="text-sm font-semibold">
                    Atur pesanan
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
                    Status, harga, tenggat, dan pembayaran. Perubahan tersimpan saat menekan Simpan.
                  </p>
                </div>
                <form id="order-edit-form" onSubmit={handleSaveOrder} className="space-y-4 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField
                      id="edit-status"
                      label="Status pesanan"
                      hint="Menentukan kolom pesanan di papan produksi."
                    >
                      <Select
                        id="edit-status"
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_META[st].label}
                            {allowedStatuses(activeOrder.status).includes(st) ? '' : ' (Manual)'}
                          </option>
                        ))}
                      </Select>
                      {editStatus === 'selesai' && workflowCompletionBlocker(activeOrder.workflow) && (
                        <p className="text-xs leading-relaxed text-[var(--v2-warning-fg)]">
                          {workflowCompletionBlocker(activeOrder.workflow)}
                        </p>
                      )}
                      {editStatus === 'selesai' && qcCompletionBlocker(activeOrder.qc) && (
                        <p className="text-xs leading-relaxed text-[var(--v2-warning-fg)]">
                          {qcCompletionBlocker(activeOrder.qc)}
                        </p>
                      )}
                    </FormField>

                    <FormField
                      id="edit-price"
                      label="Harga pesanan (Rp)"
                      hint="Total yang ditagih ke pelanggan."
                    >
                      <Input
                        id="edit-price"
                        type="text"
                        inputMode="numeric"
                        value={formatIdInput(editPrice)}
                        onChange={(e) => setEditPrice(digitsOnly(e.target.value))}
                        className="font-mono"
                      />
                    </FormField>
                  </div>

                  <div className="space-y-2">
                    <FormField
                      id="edit-deadline"
                      label="Tenggat pengerjaan"
                      hint="Batas waktu pesanan. Kosongkan bila belum ada."
                    >
                      <DateTimePicker
                        id="edit-deadline"
                        value={editDeadline}
                        onChange={setEditDeadline}
                      />
                    </FormField>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-muted)]">
                        Atur cepat
                      </span>
                      {[
                        { label: '+2 hari', days: 2 },
                        { label: '+3 hari', days: 3 },
                        { label: '+1 minggu', days: 7 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setEditDeadline(shiftDeadlineInput(editDeadline, preset.days))}
                          className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-2 py-1 font-mono text-[10px] font-medium text-[var(--v2-text-muted)] transition-colors hover:border-[var(--v2-border-strong)] hover:text-[var(--v2-text-base)] cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                      {editDeadline && (
                        <button
                          type="button"
                          onClick={() => setEditDeadline('')}
                          className="rounded-md px-2 py-1 font-mono text-[10px] font-medium text-[var(--v2-text-muted)] transition-colors hover:text-[var(--v2-danger-fg)] cursor-pointer"
                        >
                          Kosongkan
                        </button>
                      )}
                    </div>
                    <p className="font-mono text-[11px] leading-relaxed text-[var(--v2-text-muted)]">
                      {editDeadlineIso
                        ? `Tenggat aktif: ${tanggalJam(editDeadlineIso)}${editDeadlineInfo ? ` · ${editDeadlineInfo.label}` : ''}`
                        : 'Tanpa tenggat: pesanan tidak masuk hitungan pita fokus.'}
                    </p>
                  </div>

                  <div className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3.5">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <p className="text-sm font-medium">Pembayaran sudah lunas?</p>
                        <p className="text-xs text-[var(--v2-text-muted)]">
                          {activeOrder.payment_proof_note
                            ? `Bukti: ${activeOrder.payment_proof_note}`
                            : 'Centang hanya jika uangnya sudah benar-benar masuk.'}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={editPaid}
                        onChange={(e) => setEditPaid(e.target.checked)}
                        className="size-4 accent-[var(--v2-bg-accent)]"
                      />
                    </label>
                  </div>

                  <details className="rounded-md border border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
                    <summary className="comfort-target cursor-pointer px-3.5 py-2.5 text-xs font-medium text-[var(--v2-text-muted)]">
                      Detail lainnya (opsional)
                    </summary>
                    <div className="space-y-4 border-t border-[var(--v2-border-base)] p-3.5">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <FormField id="edit-order-type" label="Pesanan masuk dari">
                          <Select
                            id="edit-order-type"
                            value={editOrderType}
                            onChange={(e) => setEditOrderType(e.target.value)}
                            options={[
                              { value: 'ONLINE', label: 'Online (web)' },
                              { value: 'OFFLINE_STORE', label: 'Offline (datang ke toko)' },
                              { value: 'OFFLINE_WHATSAPP', label: 'Offline (WhatsApp)' },
                            ]}
                          />
                        </FormField>
                        <FormField id="edit-file-status" label="Kondisi file desain">
                          <Select
                            id="edit-file-status"
                            value={editFileStatus}
                            onChange={(e) => setEditFileStatus(e.target.value)}
                            options={[
                              { value: 'belum_ada', label: 'Belum ada file' },
                              { value: 'link_dikirim', label: 'Link dikirim' },
                              { value: 'upload_web', label: 'Upload web' },
                              { value: 'perlu_follow_up', label: 'Perlu follow-up' },
                              { value: 'siap_cetak', label: 'Siap cetak' },
                            ]}
                          />
                        </FormField>
                      </div>

                      <FormField
                        id="edit-priority"
                        label="Prioritas pengerjaan"
                        hint="Urgent tampil paling atas di papan produksi."
                      >
                        <Select
                          id="edit-priority"
                          value={editPriority}
                          onChange={(e) => setEditPriority(e.target.value as 'normal' | 'urgent')}
                          options={[
                            { value: 'normal', label: 'Normal' },
                            { value: 'urgent', label: 'Urgent (dikerjakan dulu)' },
                          ]}
                        />
                      </FormField>

                      <FormField
                        id="edit-spec-summary"
                        label="Spesifikasi produksi (internal)"
                        hint="Bahan, ukuran, finishing. Tidak terlihat pelanggan."
                      >
                        <Textarea
                          id="edit-spec-summary"
                          value={editSpecSummary}
                          onChange={(e) => setEditSpecSummary(e.target.value)}
                          placeholder="Contoh: Banner 280x160cm, flexi 280gsm, mata ayam 4 sudut, qty 1."
                        />
                      </FormField>

                      <FormField
                        id="edit-note"
                        label="Catatan untuk pelanggan"
                        hint="Tampil di halaman lacak pesanan."
                      >
                        <Textarea
                          id="edit-note"
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Progres terbaru atau link preview file..."
                        />
                      </FormField>
                    </div>
                  </details>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--v2-border-base)] pt-3">
                    <Button type="button" variant="secondary" onClick={() => setActiveOrder(null)}>
                      Tutup
                    </Button>
                    <Button type="submit" loading={savingOrder}>
                      <Check className="size-4" />
                      <span>Simpan Perubahan</span>
                    </Button>
                  </div>
                </form>
              </section>

              <CollapsibleSection
                title="Percakapan pelanggan"
                hint="Balas pertanyaan, revisi, atau kirim file."
                defaultOpen={
                  (messageUnread[activeOrder.code] ?? 0) > 0 && !readOverrides[activeOrder.code]
                }
              >
                <OrderConversation
                  order={activeOrder}
                  viewer="studio"
                  onUnreadChange={(count) => {
                    if (count > 0) return;
                    setReadOverrides((prev) => ({ ...prev, [activeOrder.code]: true }));
                  }}
                />
              </CollapsibleSection>

              <CollapsibleSection
                title="Desain & persetujuan"
                hint="File Drive, proof desain, dan SPK."
                defaultOpen={
                  proofByCode[activeOrder.code] === 'menunggu' ||
                  proofByCode[activeOrder.code] === 'revisi'
                }
              >
                <DriveFileVerifier order={activeOrder} />
                <OrderProofPanel
                  key={activeOrder.code}
                  order={activeOrder}
                  viewer="studio"
                  onStatusChange={(status) => {
                    if (!status) return;
                    setProofOverrides((prev) => ({ ...prev, [activeOrder.code]: status }));
                  }}
                />
                <WorkflowPanel
                  key={`wf-${activeOrder.code}`}
                  order={activeOrder}
                  latestProofStatus={proofByCode[activeOrder.code]}
                  onOrderChange={(updated) => {
                    setActiveOrder(updated);
                    void reload();
                  }}
                />
              </CollapsibleSection>

              <CollapsibleSection
                title="Produksi"
                hint="Checklist tahap pengerjaan yang ikut tampil ke pelanggan."
              >
                <ProductionChecklist
                  order={activeOrder}
                  onOrderChange={(updated) => {
                    setActiveOrder(updated);
                    void reload();
                  }}
                />
              </CollapsibleSection>

              <CollapsibleSection
                title="Cek kualitas (QC)"
                hint="Hasil cek akhir, rework, dan waste."
                defaultOpen={activeOrder.qc?.status === 'rework'}
              >
                <QcPanel
                  key={`qc-${activeOrder.code}`}
                  order={activeOrder}
                  latestProofStatus={proofByCode[activeOrder.code]}
                  onOrderChange={(updated) => {
                    setActiveOrder(updated);
                    void reload();
                  }}
                />
              </CollapsibleSection>

              <CollapsibleSection
                title="Serah terima"
                hint="Catat item yang sudah diambil pelanggan."
              >
                <PickupPanel
                  key={`pickup-${activeOrder.code}`}
                  order={activeOrder}
                  onOrderChange={(updated) => {
                    setActiveOrder(updated);
                    void reload();
                  }}
                />
              </CollapsibleSection>

              <CollapsibleSection
                title="Riwayat & tindakan lain"
                hint="Log terakhir, salin spesifikasi, buat serupa, atau hapus."
              >
                {(() => {
                  const entries = (data?.audits ?? []).filter((a) => a.target === activeOrder.code).slice(0, 8);
                  if (entries.length === 0) return null;
                  return (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[var(--v2-text-muted)]">Riwayat order</p>
                      <ul className="space-y-1">
                        {entries.map((e) => (
                          <li key={e.id} className="flex items-start justify-between gap-3 text-xs">
                            <span className="text-[var(--v2-text-muted)]">{e.action} · {e.actor}</span>
                            <span className="font-mono text-[var(--v2-text-muted)]">{tanggal(e.created_at)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => handleCopySpec(activeOrder)}>
                    <Copy className="size-3.5" />
                    <span>Salin Spesifikasi</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => { handleDuplicateOrder(activeOrder); setActiveOrder(null); }}
                  >
                    <Copy className="size-3.5" />
                    <span>Buat Serupa</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleNotifyCustomer(activeOrder)}
                    disabled={Boolean(activeOrder.customer_notified_at)}
                  >
                    <span>{activeOrder.customer_notified_at ? 'Sudah Diberitahu' : 'Tandai Diberitahu'}</span>
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(activeOrder)}>
                    <Trash2 className="size-3.5" />
                    <span>Hapus</span>
                  </Button>
                </div>
              </CollapsibleSection>
            </div>
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Hapus pesanan ${deleteTarget?.code}?`}
        description="Data pesanan ini akan dihapus permanen dan tidak bisa dipulihkan."
        confirmLabel="Ya, Hapus Pesanan"
        destructive
        loading={deleting}
        onConfirm={handleDeleteOrder}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminShell>
  );
}
