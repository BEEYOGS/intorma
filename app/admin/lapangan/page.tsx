'use client';

import { useCallback, useEffect, useState } from 'react';
import { Camera, MapPin, RefreshCw } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import type { FieldStatus, Order } from '../../../src/lib/types';

function nextFieldStatus(status: FieldStatus): FieldStatus | null {
  if (status === 'dijadwalkan') return 'berangkat';
  if (status === 'berangkat') return 'dikerjakan';
  if (status === 'dikerjakan') return 'selesai';
  return null;
}

export default function AdminLapanganPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      const json = (await res.json().catch(() => ({}))) as { orders?: Order[]; error?: string };
      if (!res.ok) {
        setError(json.error || 'Gagal memuat tugas lapangan.');
        return;
      }
      setOrders((json.orders ?? []).filter((o) => o.workflow.field.enabled));
    } catch {
      setError('Gagal terhubung ke server.');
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
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}/field`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ field: { ...order.workflow.field, status: next } }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Gagal memperbarui status lapangan.');
        return;
      }
      await load();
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
      const ses = (await sesRes.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!sesRes.ok || !ses.token) {
        setError(ses.error || 'Sesi upload Drive belum siap.');
        return;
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
        setError(init.error || 'Gagal menyiapkan upload foto.');
        return;
      }
      const putRes = await fetch(init.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      const uploaded = (await putRes.json().catch(() => ({}))) as { id?: string };
      if (!putRes.ok || !uploaded.id) {
        setError('Upload foto ke Drive gagal.');
        return;
      }
      const finRes = await fetch('/api/drive/finalize-upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-upload-token': ses.token },
        body: JSON.stringify({ driveFileId: uploaded.id }),
      });
      const fin = (await finRes.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!finRes.ok || !fin.url) {
        setError(fin.error || 'Gagal menyimpan metadata foto.');
        return;
      }
      const patchRes = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}/field`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ field: { ...order.workflow.field, after_url: fin.url } }),
      });
      const patched = (await patchRes.json().catch(() => ({}))) as { error?: string };
      if (!patchRes.ok) {
        setError(patched.error || 'Gagal menyimpan tautan foto bukti.');
        return;
      }
      setNotice(`Foto bukti terpasang untuk ${order.code} tersimpan.`);
      await load();
    } catch {
      setError('Gagal mengunggah foto bukti.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <NextAdminShell title="Tim Lapangan">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Tugas Tim Lapangan</h1>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="size-3.5" /> Muat ulang
        </button>
      </div>

      {notice && <p className="text-xs text-[var(--success-fg)]">{notice}</p>}
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}

      {loading ? (
        <p className="text-sm text-[var(--text-muted)]">Memuat tugas lapangan…</p>
      ) : orders.length === 0 ? (
        <p className="card p-6 text-sm text-[var(--text-muted)]">Belum ada tugas lapangan aktif.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {orders.map((order) => {
            const field = order.workflow.field;
            const next = nextFieldStatus(field.status);
            return (
              <article key={order.code} className="card space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs text-[var(--text-muted)]">{order.code}</p>
                    <h2 className="text-sm font-semibold">{order.name}</h2>
                  </div>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[10px] uppercase">
                    {field.status}
                  </span>
                </div>
                <p className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>{field.address || 'Alamat belum diisi'}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {next && (
                    <button
                      type="button"
                      disabled={busy === order.code}
                      onClick={() => void advance(order, next)}
                      className="inline-flex min-h-10 items-center rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] cursor-pointer disabled:opacity-50"
                    >
                      Tandai: {next}
                    </button>
                  )}
                  <label className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)] cursor-pointer">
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
