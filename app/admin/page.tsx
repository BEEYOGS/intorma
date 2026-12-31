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
  const [notice, setNotice] = useState('');
  const [proofTarget, setProofTarget] = useState<string | null>(null);
  const [proofLink, setProofLink] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofQuota, setProofQuota] = useState('3');
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('dikerjakan');
  const [bulkRunning, setBulkRunning] = useState(false);

  const toggleSelect = (code: string) => {
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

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

  const load = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setError('Sesi admin belum aktif.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) {
        setError(json.error || `Gagal memuat pesanan (HTTP ${res.status}).`);
        return;
      }
      setOrders(json.orders ?? []);
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
        if (payFilter === 'UNPAID' && (bal.state !== 'UNPAID' || o.payment_status === 'pending_review')) return false;
      }
      if (badgeFilter !== 'semua') {
        const badge = getCustomerBadge(orderCountsByWa.get(o.wa) ?? 1);
        if (badge !== badgeFilter) return false;
      }
      if (q) {
        const hay = `${o.code} ${o.name} ${o.service_label} ${o.workflow.designer} ${o.designer_code ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, query, statusFilter, payFilter, catFilter, badgeFilter, dateDdMmYy, designerFilter, orderCountsByWa]);

  const downloadSpk = async (code: string) => {
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/spk.pdf`, {
      headers: { authorization: `Bearer ${getNextAdminToken()}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SPK-${code}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const togglePaid = async (order: Order) => {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify({ paid: !order.paid, payment_status: !order.paid ? 'approved' : 'none' }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal memperbarui status bayar.');
      return;
    }
    setNotice(`Status bayar ${order.code} diperbarui.`);
    await load();
  };

  const publishProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofTarget) return;
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(proofTarget)}/proofs`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${getNextAdminToken()}`,
      },
      body: JSON.stringify({ fileLink: proofLink, note: proofNote, revisionQuota: Number(proofQuota) }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; approvalUrl?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal menerbitkan link ACC.');
      return;
    }
    const fullUrl = json.approvalUrl ? `${window.location.origin}${json.approvalUrl}` : '';
    setNotice(fullUrl ? `Link ACC diterbitkan: ${fullUrl}` : 'Proof berhasil diterbitkan.');
    setProofTarget(null);
    setProofLink('');
    setProofNote('');
  };

  return (
    <NextAdminShell title="Pesanan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pesanan &amp; SPK</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              const blob = new Blob(['\uFEFF' + ordersToCsv(filtered)], { type: 'text/csv;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `intorma-pesanan-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer hover:bg-[var(--surface-hover)]"
          >
            <Download className="size-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
          >
            <RefreshCw className="size-3.5" /> Muat ulang
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari kode, nama, layanan, desainer…"
          className="min-h-11 min-w-[200px] flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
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
          className="min-h-11 w-36 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs"
        />
        <input
          value={designerFilter}
          onChange={(e) => setDesignerFilter(e.target.value)}
          placeholder="Kode desainer"
          className="min-h-11 w-32 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
        />
      </div>

      {notice && <p className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)] break-all">{notice}</p>}
      {proofTarget && (
        <form onSubmit={publishProof} className="card space-y-3 p-4">
          <p className="text-sm font-semibold">Terbitkan Link ACC Desain — {proofTarget}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              required
              type="url"
              value={proofLink}
              onChange={(e) => setProofLink(e.target.value)}
              placeholder="URL mockup (https://drive.google.com/...)"
              className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              max={20}
              value={proofQuota}
              onChange={(e) => setProofQuota(e.target.value)}
              placeholder="Kuota revisi"
              className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
            />
          </div>
          <input
            value={proofNote}
            onChange={(e) => setProofNote(e.target.value)}
            placeholder="Catatan studio untuk pelanggan (opsional)"
            className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
          />
          <div className="flex gap-2">
            <button type="submit" className="min-h-9 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] cursor-pointer">
              Terbitkan Link ACC
            </button>
            <button type="button" onClick={() => setProofTarget(null)} className="min-h-9 rounded-md border border-[var(--border)] px-3 text-xs cursor-pointer">
              Batal
            </button>
          </div>
        </form>
      )}

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2.5 text-xs">
          <span className="font-semibold text-[var(--accent-on-soft)]">
            {selected.length} pesanan dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkRunning}
              onClick={() => void runBulk('mark_paid')}
              className="min-h-8 cursor-pointer rounded-md bg-[var(--accent)] px-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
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
              className="min-h-8 cursor-pointer rounded-md border border-[var(--border-strong)] bg-[var(--bg)] px-3 font-medium disabled:opacity-50"
            >
              Terapkan Status
            </button>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="min-h-8 cursor-pointer px-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3.5 text-xs"
        >
          <span className="text-[var(--v2-danger-fg)]">{error}</span>
          <Link href="/admin/login" className="oc-btn oc-btn-primary min-h-9">
            Masuk Admin
          </Link>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[var(--v2-text-muted)]">Memuat pesanan…</p>
      ) : (
        <div className="oc-chat-scrollbar overflow-x-auto rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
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
                <th className="px-3 py-2.5">Total</th>
                <th className="px-3 py-2.5">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-[var(--v2-text-faint)]">
                    Tidak ada pesanan pada filter ini.
                  </td>
                </tr>
              ) : filtered.map((o) => (
                <tr key={o.code}>
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${o.code}`}
                      checked={selected.includes(o.code)}
                      onChange={() => toggleSelect(o.code)}
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono font-medium">
                    <Link href={`/admin/pesanan/${o.code}`} className="text-[var(--accent)] hover:underline">
                      {o.code}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium">{o.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{tanggalJam(o.created_at)}</p>
                  </td>
                  <td className="px-3 py-2.5">{o.service_label}</td>
                  <td className="px-3 py-2.5 uppercase font-mono text-[11px]">{o.status}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => void togglePaid(o)}
                      className={`cursor-pointer hover:underline ${o.paid ? 'text-[var(--success-fg)]' : 'text-[var(--warning-fg)]'}`}
                    >
                      {o.paid ? 'Lunas' : 'Belum'}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--v2-text-base)]">{o.price != null ? rupiah(o.price) : '-'}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void downloadSpk(o.code)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-[11px] font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <Download className="size-3" /> PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProofTarget(o.code);
                          setNotice('');
                        }}
                        className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-[11px] font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <Send className="size-3" /> ACC
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NextAdminShell>
  );
}
