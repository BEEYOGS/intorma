'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, Send } from '../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../_components/NextAdminShell';
import { Select } from '../../src/components/ui/Input';
import { rupiah, tanggalJam } from '../../src/lib/format';
import { computePaymentBalance } from '../../src/lib/dp-payment';
import { ordersToCsv } from '../../src/lib/csv-roster';
import type { Order } from '../../src/lib/types';

function toDdMmYy(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

function getCustomerBadge(orderCount: number): 'NEW' | 'REPEAT' | 'VIP' {
  if (orderCount >= 5) return 'VIP';
  if (orderCount >= 2) return 'REPEAT';
  return 'NEW';
}

function statusBadgeClass(status: string): string {
  if (status === 'selesai') {
    return 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]';
  }
  if (status === 'dikerjakan') {
    return 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]';
  }
  if (status === 'revisi') {
    return 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]';
  }
  if (status === 'batal') {
    return 'border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] text-[var(--v2-danger-fg)]';
  }
  return 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]';
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('semua');
  const [payFilter, setPayFilter] = useState('semua');
  const [catFilter, setCatFilter] = useState('semua');
  const [badgeFilter, setBadgeFilter] = useState('semua');
  const [dateDdMmYy, setDateDdMmYy] = useState('');
  const [designerFilter, setDesignerFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');
  const [proofTarget, setProofTarget] = useState<string | null>(null);
  const [proofLink, setProofLink] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofQuota, setProofQuota] = useState('3');
  const [proofBusy, setProofBusy] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('dikerjakan');
  const [bulkRunning, setBulkRunning] = useState(false);

  const toggleSelect = (code: string) => {
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const load = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setUnauthorized(true);
      setError('Sesi admin belum aktif. Masuk terlebih dahulu.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memuat pesanan.');
      }
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat pesanan (HTTP ${res.status}).`);
      if (!Array.isArray(json.orders)) {
        throw new Error('Respons daftar pesanan tidak valid.');
      }
      setOrders(json.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runBulk = async (action: 'mark_paid' | 'set_status') => {
    if (selected.length === 0 || bulkRunning) return;
    setBulkRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/orders/bulk', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify(
          action === 'mark_paid'
            ? { codes: selected, action }
            : { codes: selected, action, status: bulkStatus },
        ),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk aksi massal.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        updated?: number;
        failed?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Gagal (${res.status})`);
      setNotice(
        `Bulk selesai: ${json.updated ?? 0} diperbarui${
          json.failed?.length ? `, ${json.failed.length} gagal` : ''
        }.`,
      );
      setSelected([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan aksi massal.');
    } finally {
      setBulkRunning(false);
    }
  };

  const orderCountsByWa = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders) {
      counts.set(o.wa, (counts.get(o.wa) ?? 0) + 1);
    }
    return counts;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dFilter = dateDdMmYy.trim().replace(/\D/g, '');
    const desFilter = designerFilter.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'semua' && o.status !== statusFilter) return false;
      if (catFilter !== 'semua' && o.category !== catFilter) return false;
      if (dFilter && !toDdMmYy(o.created_at).includes(dFilter)) return false;
      if (desFilter) {
        const dc = `${o.designer_code ?? ''} ${o.workflow.designer ?? ''}`.toLowerCase();
        if (!dc.includes(desFilter)) return false;
      }
      if (payFilter !== 'semua') {
        const bal = computePaymentBalance({
          total: o.price,
          paid: o.paid,
        });
        if (payFilter === 'PAID' && bal.state !== 'PAID') return false;
        if (payFilter === 'DP_PAID' && bal.state !== 'DP_PAID') return false;
        if (payFilter === 'VERIFYING' && o.payment_status !== 'pending_review') return false;
        if (
          payFilter === 'UNPAID' &&
          (bal.state !== 'UNPAID' || o.payment_status === 'pending_review')
        ) {
          return false;
        }
      }
      if (badgeFilter !== 'semua') {
        const badge = getCustomerBadge(orderCountsByWa.get(o.wa) ?? 1);
        if (badge !== badgeFilter) return false;
      }
      if (q) {
        const hay =
          `${o.code} ${o.name} ${o.service_label} ${o.workflow.designer} ${o.designer_code ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    orders,
    query,
    statusFilter,
    payFilter,
    catFilter,
    badgeFilter,
    dateDdMmYy,
    designerFilter,
    orderCountsByWa,
  ]);

  const downloadSpk = async (code: string) => {
    setBusyCode(code);
    setError('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/spk.pdf`, {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengunduh SPK.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `Gagal mengunduh SPK ${code} (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SPK-${code}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh SPK PDF.');
    } finally {
      setBusyCode(null);
    }
  };

  const togglePaid = async (order: Order) => {
    setBusyCode(order.code);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({
          paid: !order.paid,
          payment_status: !order.paid ? 'approved' : 'none',
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengubah status bayar.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui status bayar.');
      setNotice(`Status bayar ${order.code} diperbarui.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status bayar.');
    } finally {
      setBusyCode(null);
    }
  };

  const publishProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofTarget || proofBusy) return;
    setProofBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(proofTarget)}/proofs`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({
          fileLink: proofLink,
          note: proofNote,
          revisionQuota: Number(proofQuota),
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menerbitkan link ACC.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        approvalUrl?: string;
      };
      if (!res.ok) throw new Error(json.error || 'Gagal menerbitkan link ACC.');
      const fullUrl = json.approvalUrl ? `${window.location.origin}${json.approvalUrl}` : '';
      setNotice(fullUrl ? `Link ACC diterbitkan: ${fullUrl}` : 'Proof berhasil diterbitkan.');
      setProofTarget(null);
      setProofLink('');
      setProofNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan link ACC.');
    } finally {
      setProofBusy(false);
    }
  };

  return (
    <NextAdminShell title="Pesanan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Pesanan &amp; SPK
          </h1>
          <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
            {filtered.length} dari {orders.length} pesanan ditampilkan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const blob = new Blob(['\uFEFF' + ordersToCsv(filtered)], {
                type: 'text/csv;charset=utf-8',
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `intorma-pesanan-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <Download className="size-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} /> Muat ulang
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari kode, nama, layanan, desainer…"
          className="oc-input h-10 min-w-[200px] flex-1 rounded-[4px] px-3 text-sm"
        />
        <Select
          aria-label="Filter status produksi"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-w-[148px]"
        >
          <option value="semua">Semua status</option>
          <option value="menunggu">Menunggu</option>
          <option value="dikerjakan">Dikerjakan</option>
          <option value="revisi">Revisi</option>
          <option value="selesai">Selesai</option>
          <option value="batal">Batal</option>
        </Select>
        <Select
          aria-label="Filter status pembayaran"
          value={payFilter}
          onChange={(e) => setPayFilter(e.target.value)}
          className="min-w-[148px]"
        >
          <option value="semua">Semua bayar</option>
          <option value="UNPAID">UNPAID</option>
          <option value="VERIFYING">VERIFYING</option>
          <option value="DP_PAID">DP_PAID</option>
          <option value="PAID">PAID</option>
        </Select>
        <Select
          aria-label="Filter kategori"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="min-w-[148px]"
        >
          <option value="semua">Semua kategori</option>
          <option value="print">Cetak</option>
          <option value="design">Desain</option>
          <option value="other">Lainnya</option>
        </Select>
        <Select
          aria-label="Filter badge pelanggan"
          value={badgeFilter}
          onChange={(e) => setBadgeFilter(e.target.value)}
          className="min-w-[140px]"
        >
          <option value="semua">Semua badge</option>
          <option value="NEW">NEW</option>
          <option value="REPEAT">REPEAT</option>
          <option value="VIP">VIP</option>
        </Select>
        <input
          value={dateDdMmYy}
          onChange={(e) => setDateDdMmYy(e.target.value)}
          placeholder="Tanggal (ddmmyy)"
          className="oc-input h-10 w-36 rounded-[4px] px-3 font-mono text-xs tabular-nums"
        />
        <input
          value={designerFilter}
          onChange={(e) => setDesignerFilter(e.target.value)}
          placeholder="Kode desainer"
          className="oc-input h-10 w-32 rounded-[4px] px-3 text-xs"
        />
      </div>

      {notice && (
        <div
          role="status"
          className="break-all rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
        >
          {notice}
        </div>
      )}

      {proofTarget && (
        <form onSubmit={publishProof} className="oc-card space-y-3 p-4">
          <p className="text-sm font-semibold text-[var(--v2-text-base)]">
            Terbitkan Link ACC Desain —{' '}
            <span className="font-mono tabular-nums">{proofTarget}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              type="url"
              value={proofLink}
              onChange={(e) => setProofLink(e.target.value)}
              placeholder="URL mockup (https://drive.google.com/...)"
              className="oc-input h-10 rounded-[4px] px-3 text-xs sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              max={20}
              value={proofQuota}
              onChange={(e) => setProofQuota(e.target.value)}
              placeholder="Kuota revisi"
              className="oc-input h-10 rounded-[4px] px-3 text-xs tabular-nums"
            />
          </div>
          <input
            value={proofNote}
            onChange={(e) => setProofNote(e.target.value)}
            placeholder="Catatan studio untuk pelanggan (opsional)"
            className="oc-input h-10 w-full rounded-[4px] px-3 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={proofBusy}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
            >
              Terbitkan Link ACC
            </button>
            <button
              type="button"
              onClick={() => setProofTarget(null)}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-4 py-2.5 text-xs">
          <span className="font-semibold tabular-nums text-[var(--v2-info-fg)]">
            {selected.length} pesanan dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkRunning}
              onClick={() => void runBulk('mark_paid')}
              className="oc-btn oc-btn-contrast min-h-8 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
            >
              Tandai Lunas
            </button>
            <Select
              aria-label="Status bulk"
              size="sm"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="w-36"
            >
              <option value="menunggu">Menunggu</option>
              <option value="dikerjakan">Dikerjakan</option>
              <option value="revisi">Revisi</option>
              <option value="selesai">Selesai</option>
              <option value="batal">Batal</option>
            </Select>
            <button
              type="button"
              disabled={bulkRunning}
              onClick={() => void runBulk('set_status')}
              className="oc-btn oc-btn-neutral min-h-8 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
            >
              Terapkan Status
            </button>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="min-h-8 cursor-pointer px-2 text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--v2-danger-fg)]"
        >
          <span>{error}</span>
          {unauthorized && (
            <Link
              href="/admin/login"
              className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
            >
              Masuk Admin
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-sm text-[var(--v2-text-muted)]">
          Memuat pesanan…
        </p>
      ) : (
        <div className="oc-chat-scrollbar overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
              <tr>
                <th className="w-9 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua pesanan"
                    checked={filtered.length > 0 && selected.length === filtered.length}
                    onChange={(e) =>
                      setSelected(e.target.checked ? filtered.map((o) => o.code) : [])
                    }
                  />
                </th>
                <th className="px-3 py-2.5">Kode</th>
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Layanan</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Bayar</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-[var(--v2-text-faint)]">
                    Tidak ada pesanan pada filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
                  <tr key={o.code} className="hover:bg-[var(--v2-row-hover)]">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${o.code}`}
                        checked={selected.includes(o.code)}
                        onChange={() => toggleSelect(o.code)}
                      />
                    </td>
                    <td className="px-3 py-2.5 font-mono font-medium tabular-nums">
                      <Link
                        href={`/admin/pesanan/${encodeURIComponent(o.code)}`}
                        className="text-[var(--v2-text-accent)] hover:underline"
                      >
                        {o.code}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[var(--v2-text-base)]">{o.name}</p>
                      <p className="text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                        {tanggalJam(o.created_at)}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--v2-text-muted)]">{o.service_label}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] uppercase ${statusBadgeClass(o.status)}`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        disabled={busyCode === o.code}
                        onClick={() => void togglePaid(o)}
                        className={`cursor-pointer font-mono text-[11px] hover:underline disabled:opacity-50 ${
                          o.paid ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'
                        }`}
                      >
                        {o.paid ? 'Lunas' : 'Belum'}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--v2-text-base)]">
                      {o.price != null ? rupiah(o.price) : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyCode === o.code}
                          onClick={() => void downloadSpk(o.code)}
                          className="oc-btn oc-btn-neutral inline-flex min-h-8 items-center gap-1 rounded-[4px] px-2.5 text-[11px] font-medium disabled:opacity-50"
                        >
                          <Download className="size-3" /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProofTarget(o.code);
                            setNotice('');
                          }}
                          className="oc-btn oc-btn-neutral inline-flex min-h-8 items-center gap-1 rounded-[4px] px-2.5 text-[11px] font-medium"
                        >
                          <Send className="size-3" /> ACC
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </NextAdminShell>
  );
}
