'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  FileDown,
  FolderOpen,
  Printer,
  Send,
} from '../../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../../_components/NextAdminShell';
import { Select } from '../../../../src/components/ui/Input';
import { computePaymentBalance } from '../../../../src/lib/dp-payment';
import { buildDriveFolderName } from '../../../../src/lib/spk-folder';
import {
  digitsOnly,
  formatIdInput,
  formatWaDisplay,
  rupiah,
  tanggalJam,
} from '../../../../src/lib/format';
import type {
  DesignStage,
  Order,
  OrderMessage,
  OrderProof,
  OrderStatus,
} from '../../../../src/lib/types';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminOrderDetailPage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? '').toUpperCase();

  const [order, setOrder] = useState<Order | null>(null);
  const [proofs, setProofs] = useState<OrderProof[]>([]);
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const [notice, setNotice] = useState('');

  const [priceInput, setPriceInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [designerInput, setDesignerInput] = useState('');
  const [proofLink, setProofLink] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [msgText, setMsgText] = useState('');

  const loadAll = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError('');
    setUnauthorized(false);
    try {
      const headers = authHeaders();
      const [ordRes, prfRes, msgRes] = await Promise.all([
        fetch(`/api/admin/orders/${encodeURIComponent(code)}`, { headers }),
        fetch(`/api/admin/orders/${encodeURIComponent(code)}/proofs`, { headers }),
        fetch(`/api/admin/orders/${encodeURIComponent(code)}/messages`, { headers }),
      ]);
      if (ordRes.status === 401 || ordRes.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const ordJson = (await ordRes.json().catch(() => ({}))) as { order?: Order; error?: string };
      if (!ordRes.ok || !ordJson.order) {
        throw new Error(ordJson.error || 'Pesanan tidak ditemukan.');
      }
      setOrder(ordJson.order);
      setPriceInput(ordJson.order.price != null ? String(ordJson.order.price) : '');
      setNoteInput(ordJson.order.admin_note ?? '');
      setDesignerInput(ordJson.order.workflow.designer ?? '');

      if (prfRes.ok) {
        const prfJson = (await prfRes.json().catch(() => ({}))) as { proofs?: OrderProof[] };
        setProofs(Array.isArray(prfJson.proofs) ? prfJson.proofs : []);
      }
      if (msgRes.ok) {
        const msgJson = (await msgRes.json().catch(() => ({}))) as { messages?: OrderMessage[] };
        setMessages(Array.isArray(msgJson.messages) ? msgJson.messages : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail pesanan.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const patchOrder = async (patch: Record<string, unknown>, successMsg: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memperbarui pesanan.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui pesanan.');
      setNotice(successMsg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui pesanan.');
    } finally {
      setBusy(false);
    }
  };

  const patchWorkflow = async (patch: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/workflow`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk memperbarui workflow.');
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui workflow.');
      setNotice('Workflow SPK diperbarui.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui workflow.');
    } finally {
      setBusy(false);
    }
  };

  const duplicateOrder = async () => {
    if (!order) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.code)}/duplicate`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk menduplikat pesanan.');
      }
      const json = (await res.json().catch(() => ({}))) as { order?: Order; error?: string };
      if (!res.ok || !json.order) throw new Error(json.error || 'Gagal menduplikat pesanan.');
      setNotice(`Pesanan baru berhasil dibuat: ${json.order.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menduplikat pesanan.');
    } finally {
      setBusy(false);
    }
  };

  const publishProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/proofs`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          fileLink: proofLink.trim(),
          note: proofNote.trim(),
          revisionQuota: 3,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengirim proof ACC.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        approvalUrl?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || 'Gagal mengirim proof ACC.');
      setProofLink('');
      setProofNote('');
      setNotice(
        json.approvalUrl ? `Proof diterbitkan! Link ACC: ${json.approvalUrl}` : 'Proof diterbitkan.',
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim proof ACC.');
    } finally {
      setBusy(false);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = msgText.trim();
    if (!text) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/messages`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ body: text }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengirim pesan.');
      }
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || 'Gagal mengirim pesan.');
      }
      setMsgText('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <NextAdminShell title={`Pesanan ${code}`}>
        <p className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-6 text-sm text-[var(--v2-text-muted)]">
          Memuat detail pesanan…
        </p>
      </NextAdminShell>
    );
  }

  if (!order) {
    return (
      <NextAdminShell title={`Pesanan ${code}`}>
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2.5 text-xs text-[var(--v2-danger-fg)]"
        >
          <span>{error || 'Pesanan tidak ditemukan.'}</span>
          {unauthorized && (
            <Link
              href="/admin/login"
              className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
            >
              Masuk Admin
            </Link>
          )}
        </div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-xs text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
        >
          <ArrowLeft className="size-3.5" /> Kembali ke daftar pesanan
        </Link>
      </NextAdminShell>
    );
  }

  const balance = computePaymentBalance({ total: order.price, paid: order.paid });
  const folderName = buildDriveFolderName(order.name, order.workflow.designer);

  return (
    <NextAdminShell title={`Pesanan ${order.code}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 text-xs text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]"
          >
            <ArrowLeft className="size-3.5" /> Kembali ke Pesanan
          </Link>
          <h1 className="font-mono text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[var(--v2-text-base)]">
            {order.code}
          </h1>
          <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
            {order.name} · {formatWaDisplay(order.wa)} · {tanggalJam(order.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void duplicateOrder()}
            className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
          >
            <Copy className="size-3.5" /> Duplikat
          </button>
          <a
            href={`/api/admin/orders/${encodeURIComponent(order.code)}/spk.pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
          >
            <FileDown className="size-3.5" /> SPK PDF
          </a>
          <Link
            href={`/nota/${encodeURIComponent(order.code)}`}
            target="_blank"
            className="oc-btn oc-btn-neutral inline-flex min-h-9 items-center gap-1.5 rounded-[4px] px-3 text-xs font-medium"
          >
            <Printer className="size-3.5" /> Nota A4
          </Link>
        </div>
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

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="oc-card space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              Status &amp; Pembayaran
            </h2>
            <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-0.5 font-mono text-[10px] text-[var(--v2-text-muted)]">
              {balance.state}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">
                Status Produksi
              </span>
              <Select
                aria-label="Status produksi"
                disabled={busy}
                value={order.status}
                onChange={(e) =>
                  void patchOrder(
                    { status: e.target.value as OrderStatus },
                    'Status produksi diperbarui.',
                  )
                }
              >
                <option value="menunggu">Menunggu</option>
                <option value="dikerjakan">Dikerjakan</option>
                <option value="revisi">Revisi</option>
                <option value="selesai">Selesai</option>
                <option value="batal">Batal</option>
              </Select>
            </div>
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">
                Total Harga (Rp)
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(priceInput)}
                  onChange={(e) => setPriceInput(digitsOnly(e.target.value))}
                  className="oc-input h-10 min-w-0 flex-1 rounded-[4px] px-3 font-mono text-sm tabular-nums"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void patchOrder(
                      { price: priceInput === '' ? null : Number(digitsOnly(priceInput)) },
                      'Harga diperbarui.',
                    )
                  }
                  className="oc-btn oc-btn-neutral min-h-10 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs text-[var(--v2-text-muted)]">
            Sisa tagihan:{' '}
            <strong className="font-mono tabular-nums text-[var(--v2-text-base)]">
              {balance.state === 'PAID' ? 'LUNAS' : rupiah(balance.remainingAmount)}
            </strong>
          </div>

          {!order.paid && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void patchOrder(
                  { paid: true, payment_status: 'approved' },
                  'Pembayaran ditandai lunas.',
                )
              }
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
            >
              <CheckCircle2 className="size-3.5" /> Tandai Lunas
            </button>
          )}

          <div className="space-y-1.5">
            <span className="text-xs text-[var(--v2-text-muted)]">Catatan Admin</span>
            <textarea
              rows={2}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="oc-input w-full rounded-[4px] p-2.5 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void patchOrder({ admin_note: noteInput }, 'Catatan disimpan.')}
              className="oc-btn oc-btn-neutral min-h-9 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
            >
              Simpan Catatan
            </button>
          </div>
        </section>

        <section className="oc-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            Workflow SPK &amp; Folder
          </h2>
          <p className="inline-flex items-center gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2 font-mono text-xs text-[var(--v2-text-base)]">
            <FolderOpen className="size-4 shrink-0 text-[var(--v2-text-accent)]" />
            {folderName}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Tahap Desain</span>
              <Select
                aria-label="Tahap desain"
                disabled={busy}
                value={order.workflow.design_stage}
                onChange={(e) => void patchWorkflow({ design_stage: e.target.value as DesignStage })}
              >
                <option value="brief">Brief</option>
                <option value="desain">Desain</option>
                <option value="verifikasi">Verifikasi</option>
                <option value="revisi">Revisi</option>
                <option value="siap">Siap Cetak</option>
                <option value="tidak_wajib">Tanpa Desain</option>
              </Select>
            </div>
            <div>
              <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Kode Desainer</span>
              <div className="flex gap-2">
                <input
                  value={designerInput}
                  onChange={(e) => setDesignerInput(e.target.value)}
                  placeholder="mis. YG"
                  className="oc-input h-10 min-w-0 flex-1 rounded-[4px] px-3 font-mono text-sm uppercase"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void patchWorkflow({ designer: designerInput })}
                  className="oc-btn oc-btn-neutral min-h-10 rounded-[4px] px-3 text-xs font-medium disabled:opacity-50"
                >
                  Set
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t-[0.5px] border-[var(--v2-border-muted)] pt-4">
            <h3 className="text-xs font-semibold tabular-nums text-[var(--v2-text-base)]">
              Gerbang ACC Desain ({proofs.length})
            </h3>
            <form onSubmit={publishProof} className="space-y-2">
              <input
                required
                value={proofLink}
                onChange={(e) => setProofLink(e.target.value)}
                placeholder="Link preview mockup (https://…)"
                className="oc-input h-10 w-full rounded-[4px] px-3 text-xs"
              />
              <input
                value={proofNote}
                onChange={(e) => setProofNote(e.target.value)}
                placeholder="Catatan proof (opsional)"
                className="oc-input h-10 w-full rounded-[4px] px-3 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold disabled:opacity-50"
              >
                <Send className="size-3.5" /> Terbitkan Link ACC
              </button>
            </form>
            {proofs.length > 0 && (
              <ul className="space-y-1.5 pt-2 text-xs">
                {proofs.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-2.5 py-1.5"
                  >
                    <span className="tabular-nums text-[var(--v2-text-muted)]">
                      v{p.version} ·{' '}
                      <strong className="capitalize text-[var(--v2-text-base)]">{p.status}</strong>
                    </span>
                    {p.approval_token && (
                      <Link
                        href={`/acc/${encodeURIComponent(p.approval_token)}`}
                        target="_blank"
                        className="font-mono text-[var(--v2-text-accent)] underline"
                      >
                        /acc/{p.approval_token.slice(0, 8)}…
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <section className="oc-card space-y-3 p-5">
        <h2 className="text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
          Pesan Pesanan ({messages.length})
        </h2>
        <div className="oc-chat-scrollbar max-h-64 space-y-2 overflow-y-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3">
          {messages.length === 0 ? (
            <p className="text-xs text-[var(--v2-text-faint)]">
              Belum ada pesan pada pesanan ini.
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === 'studio' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[78%] rounded-[6px] border-[0.5px] px-3 py-2 text-xs text-[var(--v2-text-base)] ${
                    m.sender === 'studio'
                      ? 'border-[var(--v2-info-border)] bg-[#17233b]'
                      : 'border-[var(--v2-border-muted)] bg-[#191919]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.body}</p>
                </div>
              </div>
            ))
          )}
        </div>
        <form onSubmit={sendMessage} className="flex gap-2">
          <input
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            placeholder="Kirim catatan ke pelanggan…"
            className="oc-input h-10 flex-1 rounded-[4px] px-3 text-sm"
          />
          <button
            type="submit"
            disabled={busy || !msgText.trim()}
            className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
          >
            <ArrowUp className="size-3.5" /> Kirim
          </button>
        </form>
      </section>
    </NextAdminShell>
  );
}
