'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Camera, MapPin, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { FieldStatus, Order } from '../../../src/lib/types';

function nextFieldStatus(status: FieldStatus): FieldStatus | null {
  if (status === 'dijadwalkan') return 'berangkat';
  if (status === 'berangkat') return 'dikerjakan';
  if (status === 'dikerjakan') return 'selesai';
  return null;
}

function statusBadgeClass(status: FieldStatus): string {
  if (status === 'selesai') {
    return 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]';
  }
  if (status === 'dikerjakan') {
    return 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]';
  }
  if (status === 'berangkat') {
    return 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]';
  }
  return 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]';
}

export default function AdminLapanganPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) throw new Error(json.error || `Gagal memuat tugas lapangan (${res.status}).`);
      setOrders((json.orders ?? []).filter((o) => o.workflow.field.enabled));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const advance = async (order: Order, next: FieldStatus) => {
    setBusy(order.code);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}/field`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ field: { ...order.workflow.field, status: next } }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memperbarui status.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui status lapangan.');
      setNotice(`Status lapangan ${order.code} diperbarui menjadi ${next}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status lapangan.');
    } finally {
      setBusy(null);
    }
  };

  const uploadProofPhoto = async (order: Order, file: File) => {
    setBusy(order.code);
    setError('');
    setNotice('');
    try {
      const token = getNextAdminToken();
      const sesRes = await fetch('/api/upload/session', {
        headers: { authorization: `Bearer ${token}` },
      });
      if (sesRes.status === 401 || sesRes.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengunggah foto.');
      }
      const ses = (await sesRes.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!sesRes.ok || !ses.token) {
        throw new Error(ses.error || 'Sesi upload Drive belum siap.');
      }
      const initRes = await fetch('/api/drive/init-upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-upload-token': ses.token },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          fileSize: file.size,
        }),
      });
      const init = (await initRes.json().catch(() => ({}))) as { uploadUrl?: string; error?: string };
      if (!initRes.ok || !init.uploadUrl) {
        throw new Error(init.error || 'Gagal menyiapkan upload foto.');
      }
      const putRes = await fetch(init.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      const uploaded = (await putRes.json().catch(() => ({}))) as { id?: string };
      if (!putRes.ok || !uploaded.id) {
        throw new Error('Upload foto ke Drive gagal.');
      }
      const finRes = await fetch('/api/drive/finalize-upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-upload-token': ses.token },
        body: JSON.stringify({ driveFileId: uploaded.id }),
      });
      const fin = (await finRes.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!finRes.ok || !fin.url) {
        throw new Error(fin.error || 'Gagal menyimpan metadata foto.');
      }
      const patchRes = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}/field`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ field: { ...order.workflow.field, after_url: fin.url } }),
      });
      const patched = (await patchRes.json().catch(() => ({}))) as { error?: string };
      if (!patchRes.ok) {
        throw new Error(patched.error || 'Gagal menyimpan tautan foto bukti.');
      }
      setNotice(`Foto bukti terpasang untuk ${order.code} tersimpan.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto bukti.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <NextAdminShell title="Tim Lapangan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Tugas Tim Lapangan
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)] tabular-nums">
            {orders.length} tugas pemasangan aktif · pembaruan status dan bukti foto Drive.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-[6px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs text-[var(--v2-success-fg)]"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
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
          Memuat tugas lapangan…
        </p>
      ) : orders.length === 0 ? (
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-center text-sm text-[var(--v2-text-faint)]">
          Belum ada tugas lapangan aktif.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {orders.map((order) => {
            const field = order.workflow.field;
            const next = nextFieldStatus(field.status);
            return (
              <article key={order.code} className="oc-card space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                      {order.code}
                    </p>
                    <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">{order.name}</h2>
                  </div>
                  <span
                    className={`inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] uppercase ${statusBadgeClass(field.status)}`}
                  >
                    {field.status}
                  </span>
                </div>
                <p className="flex items-start gap-1.5 text-xs text-[var(--v2-text-muted)]">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-[var(--v2-text-faint)]" />
                  <span>{field.address || 'Alamat belum diisi'}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {next && (
                    <button
                      type="button"
                      disabled={busy === order.code}
                      onClick={() => void advance(order, next)}
                      className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
                    >
                      Tandai: {next}
                    </button>
                  )}
                  <label className="oc-btn oc-btn-neutral inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium">
                    <Camera className="size-3.5" aria-hidden="true" />
                    <span>{field.after_url ? 'Ganti foto bukti' : 'Upload foto bukti'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      disabled={busy === order.code}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void uploadProofPhoto(order, file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </NextAdminShell>
  );
}
