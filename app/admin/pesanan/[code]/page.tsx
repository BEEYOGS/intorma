'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ArrowUp, CheckCircle2, Copy, FileDown, FolderOpen, Printer, Send } from '../../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../../_components/NextAdminShell';
import { Select } from '../../../../src/components/ui/Input';
import { computePaymentBalance } from '../../../../src/lib/dp-payment';
import { buildDriveFolderName } from '../../../../src/lib/spk-folder';
import { formatWaDisplay, rupiah, tanggalJam } from '../../../../src/lib/format';
import type { DesignStage, Order, OrderMessage, OrderProof, OrderStatus } from '../../../../src/lib/types';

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
  const [error, setError] = useState('');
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
    try {
      const headers = authHeaders();
      const [ordRes, prfRes, msgRes] = await Promise.all([
        fetch(`/api/admin/orders/${encodeURIComponent(code)}`, { headers }),
        fetch(`/api/admin/orders/${encodeURIComponent(code)}/proofs`, { headers }),
        fetch(`/api/admin/orders/${encodeURIComponent(code)}/messages`, { headers }),
      ]);
      const ordJson = (await ordRes.json().catch(() => ({}))) as { order?: Order; error?: string };
      if (!ordRes.ok || !ordJson.order) {
        throw new Error(ordJson.error || 'Pesanan tidak ditemukan.');
      }
      setOrder(ordJson.order);
      setPriceInput(ordJson.order.price != null ? String(ordJson.order.price) : '');
      setNoteInput(ordJson.order.admin_note ?? '');
      setDesignerInput(ordJson.order.workflow.designer ?? '');

      if (prfRes.ok) {
        const prfJson = (await prfRes.json()) as { proofs?: OrderProof[] };
        setProofs(prfJson.proofs ?? []);
      }
      if (msgRes.ok) {
        const msgJson = (await msgRes.json()) as { messages?: OrderMessage[] };
        setMessages(msgJson.messages ?? []);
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
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal memperbarui pesanan.');
      return;
    }
    setNotice(successMsg);
    await loadAll();
  };

  const patchWorkflow = async (patch: Record<string, unknown>) => {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/workflow`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal memperbarui workflow.');
      return;
    }
    setNotice('Workflow SPK diperbarui.');
    await loadAll();
  };

  const publishProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/proofs`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ fileLink: proofLink.trim(), note: proofNote.trim(), revisionQuota: 3 }),
    });
    const json = (await res.json().catch(() => ({}))) as { approvalUrl?: string; error?: string };
    if (!res.ok) {
      setError(json.error || 'Gagal mengirim proof ACC.');
      return;
    }
    setProofLink('');
    setProofNote('');
    setNotice(json.approvalUrl ? `Proof diterbitkan! Link ACC: ${json.approvalUrl}` : 'Proof diterbitkan.');
    await loadAll();
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = msgText.trim();
    if (!text) return;
    setError('');
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}/messages`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ body: text }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error || 'Gagal mengirim pesan.');
      return;
    }
    setMsgText('');
    await loadAll();
  };

  if (loading) {
    return (
      <NextAdminShell title={`Pesanan ${code}`}>
        <p className="text-sm text-[var(--text-muted)]">Memuat detail pesanan…</p>
      </NextAdminShell>
    );
  }

  if (!order) {
    return (
      <NextAdminShell title={`Pesanan ${code}`}>
        <p className="text-sm text-[var(--danger-fg)]">{error || 'Pesanan tidak ditemukan.'}</p>
        <Link href="/admin" className="text-sm underline">
          &larr; Kembali ke daftar pesanan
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
            className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="size-3.5" /> Kembali ke Pesanan
          </Link>
          <h1 className="font-mono text-2xl font-semibold tracking-tight">{order.code}</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {order.name} · {formatWaDisplay(order.wa)} · {tanggalJam(order.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await fetch(`/api/admin/orders/${order.code}/duplicate`, {
                method: 'POST',
                headers: authHeaders(),
              });
              const json = (await res.json().catch(() => ({}))) as { order?: Order; error?: string };
              if (!res.ok || !json.order) {
                setError(json.error || 'Gagal menduplikat pesanan.');
                return;
              }
              setNotice(`Pesanan baru berhasil dibuat: ${json.order.code}`);
            }}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <Copy className="size-4" /> Duplikat
          </button>
          <a
            href={`/api/admin/orders/${order.code}/spk.pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <FileDown className="size-4" /> SPK PDF
          </a>
          <Link
            href={`/nota/${order.code}`}
            target="_blank"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <Printer className="size-4" /> Nota A4
          </Link>
        </div>
      </div>

      {notice && <p className="rounded-md border border-[var(--success)]/40 bg-[var(--success)]/10 p-3 text-xs text-[var(--success-fg)]">{notice}</p>}
      {error && <p className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs text-[var(--danger-fg)]">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Status & Pembayaran */}
        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Status &amp; Pembayaran</h2>
            <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 font-mono text-[10px]">
              {balance.state}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs text-[var(--text-muted)]">Status Produksi</span>
              <Select
                aria-label="Status produksi"
                value={order.status}
                onChange={(e) =>
                  void patchOrder({ status: e.target.value as OrderStatus }, 'Status produksi diperbarui.')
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
              <span className="mb-1 block text-xs text-[var(--text-muted)]">Total Harga (Rp)</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    void patchOrder({ price: priceInput === '' ? null : Number(priceInput) }, 'Harga diperbarui.')
                  }
                  className="min-h-11 cursor-pointer rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
                >
                  Simpan
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs text-[var(--text-secondary)]">
            Sisa tagihan: <strong className="font-mono">{balance.state === 'PAID' ? 'LUNAS' : rupiah(balance.remainingAmount)}</strong>
          </div>

          {!order.paid && (
            <button
              type="button"
              onClick={() => void patchOrder({ paid: true, payment_status: 'approved' }, 'Pembayaran ditandai lunas.')}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)]"
            >
              <CheckCircle2 className="size-4" /> Tandai Lunas
            </button>
          )}

          <div className="space-y-1.5">
            <span className="text-xs text-[var(--text-muted)]">Catatan Admin</span>
            <textarea
              rows={2}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => void patchOrder({ admin_note: noteInput }, 'Catatan disimpan.')}
              className="min-h-9 cursor-pointer rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
            >
              Simpan Catatan
            </button>
          </div>
        </section>

        {/* SPK Workflow */}
        <section className="card space-y-4 p-5">
          <h2 className="text-base font-semibold">Workflow SPK &amp; Folder</h2>
          <p className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs">
            <FolderOpen className="size-4 shrink-0 text-[var(--accent)]" />
            {folderName}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs text-[var(--text-muted)]">Tahap Desain</span>
              <Select
                aria-label="Tahap desain"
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
              <span className="mb-1 block text-xs text-[var(--text-muted)]">Kode Desainer</span>
              <div className="flex gap-2">
                <input
                  value={designerInput}
                  onChange={(e) => setDesignerInput(e.target.value)}
                  placeholder="mis. YG"
                  className="min-h-11 min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm uppercase"
                />
                <button
                  type="button"
                  onClick={() => void patchWorkflow({ designer: designerInput })}
                  className="min-h-11 cursor-pointer rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
                >
                  Set
                </button>
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--border)] pt-4 space-y-2">
            <h3 className="text-sm font-semibold">Gerbang ACC Desain ({proofs.length})</h3>
            <form onSubmit={publishProof} className="space-y-2">
              <input
                required
                value={proofLink}
                onChange={(e) => setProofLink(e.target.value)}
                placeholder="Link preview mockup (https://...)"
                className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
              />
              <input
                value={proofNote}
                onChange={(e) => setProofNote(e.target.value)}
                placeholder="Catatan proof (opsional)"
                className="min-h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
              />
              <button
                type="submit"
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]"
              >
                <Send className="size-3.5" /> Terbitkan Link ACC
              </button>
            </form>
            {proofs.length > 0 && (
              <ul className="space-y-1.5 pt-2 text-xs">
                {proofs.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] px-2.5 py-1.5">
                    <span>
                      v{p.version} · <strong className="capitalize">{p.status}</strong>
                    </span>
                    {p.approval_token && (
                      <Link href={`/acc/${p.approval_token}`} target="_blank" className="font-mono text-[var(--accent)] underline">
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

      {/* Pesan Pesanan */}
      <section className="card space-y-3 p-5">
        <h2 className="text-base font-semibold">Pesan Pesanan ({messages.length})</h2>
        <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--bg)] p-3">
          {messages.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada pesan pada pesanan ini.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.sender === 'studio' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[78%] rounded-xl px-3 py-2 text-xs ${
                    m.sender === 'studio'
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'border border-[var(--border)] bg-[var(--surface)]'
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
            className="min-h-10 flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
          />
          <button
            type="submit"
            disabled={!msgText.trim()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            <ArrowUp className="size-4" /> Kirim
          </button>
        </form>
      </section>
    </NextAdminShell>
  );
}
