'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, RefreshCw, Send } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { WA_QUICK_REPLIES } from '../../../src/lib/wa-quick-replies';
import { tanggalJam } from '../../../src/lib/format';

interface GowaChatRow {
  jid: string;
  name: string;
  lastMessageTime: string;
  archived: boolean;
}

interface GowaInboxResponse {
  ok: boolean;
  total: number;
  chats: GowaChatRow[];
  error?: string;
  status?: {
    provider: string;
    reachable: boolean;
    sessionStatus: string | null;
    device: string | null;
  };
}

export default function AdminWaInboxPage() {
  const [data, setData] = useState<GowaInboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [targetPhone, setTargetPhone] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const token = getNextAdminToken();
    if (!token) {
      setLoadError('Sesi admin belum aktif.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/admin/wa/gowa/chats?limit=30', {
        headers: { authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => null)) as GowaInboxResponse | null;
      if (!res.ok) {
        setLoadError(json?.error || `Gagal memuat daftar chat GoWA (HTTP ${res.status}).`);
        return;
      }
      if (json) setData(json);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menghubungi server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const copyReply = async (id: string, text: string) => {
    setDraft(text);
    const result = await copyText(text);
    if (result.ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1800);
    }
  };

  const sendMessage = async () => {
    if (!targetPhone.trim() || !draft.trim()) return;
    setSending(true);
    setSendFeedback(null);
    try {
      const res = await fetch('/api/admin/wa/gowa/send', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ phone: targetPhone.trim(), message: draft.trim() }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (res.ok && json?.ok) {
        setSendFeedback({ ok: true, text: `Pesan berhasil dikirim ke ${targetPhone.trim()}!` });
        setDraft('');
        void load();
      } else {
        setSendFeedback({ ok: false, text: json?.error || `Gagal mengirim (HTTP ${res.status}).` });
      }
    } catch (err) {
      setSendFeedback({ ok: false, text: err instanceof Error ? err.message : 'Gagal menghubungi server.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <NextAdminShell title="WhatsApp Inbox (GoWA)">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">
              Inbox &amp; Kirim WhatsApp GoWA Live
            </h1>
            <p className="font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
              Perangkat GoWA {data?.status?.device || 'belum terhubung'} ({data?.total ?? 0} total chat tersinkron).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="oc-btn oc-btn-neutral min-h-10 cursor-pointer text-xs"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3.5 text-xs"
          >
            <span className="text-[var(--v2-danger-fg)]">{loadError}</span>
            <Link href="/admin/login" className="oc-btn oc-btn-primary min-h-9">
              Masuk Admin
            </Link>
          </div>
        )}

        {/* Status Bar */}
        <div className="oc-card flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <div className="inline-flex items-center gap-2">
            <span
              className={`inline-block size-2 rounded-full ${
                data?.status?.sessionStatus === 'ready'
                  ? 'bg-[var(--v2-success-fg)]'
                  : 'bg-[var(--v2-warning-fg)]'
              }`}
            />
            <span className="font-mono uppercase text-[var(--v2-text-base)]">
              {data?.status?.provider ?? 'gowa'} · {data?.status?.sessionStatus ?? 'memeriksa'}
            </span>
          </div>
          <span className="text-[var(--v2-text-muted)]">
            {data?.error ? data.error : `Tersinkron ${data?.chats.length ?? 0} percakapan terbaru`}
          </span>
        </div>

        {/* Composer Kirim WA Langsung */}
        <section className="oc-card space-y-4 p-5">
          <h2 className="text-[13px] font-semibold text-[var(--v2-text-base)]">Kirim Pesan WhatsApp Langsung</h2>
          <div className="grid gap-3 md:grid-cols-[220px_1fr]">
            <label className="text-xs text-[var(--v2-text-muted)]">
              Nomor Tujuan
              <input
                value={targetPhone}
                onChange={(e) => setTargetPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="oc-input mt-1 min-h-11 font-mono text-sm"
              />
            </label>
            <label className="text-xs text-[var(--v2-text-muted)]">
              Isi Pesan
              <textarea
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tulis pesan atau klik template balasan cepat di bawah…"
                className="mt-1 w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3 py-2 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {WA_QUICK_REPLIES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void copyReply(r.id, r.text)}
                  className="oc-btn oc-btn-neutral min-h-10 cursor-pointer text-xs"
                >
                  <Copy className="size-3.5 text-[var(--v2-text-accent)]" aria-hidden="true" />
                  {copiedId === r.id ? 'Terisi & Tersalin!' : r.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={sending || !targetPhone.trim() || !draft.trim()}
              onClick={() => void sendMessage()}
              className="oc-btn oc-btn-primary min-h-11 cursor-pointer px-4 text-xs disabled:opacity-50"
            >
              <Send className="size-3.5" aria-hidden="true" />
              {sending ? 'Mengirim…' : 'Kirim WA'}
            </button>
          </div>
          {sendFeedback && (
            <p className={`text-xs font-medium ${sendFeedback.ok ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]'}`}>
              {sendFeedback.text}
            </p>
          )}
        </section>

        {/* Tabel Chat Masuk */}
        <div className="oc-chat-scrollbar overflow-x-auto rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
              <tr>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3">Nomor / JID</th>
                <th className="px-4 py-3 text-right">Aktivitas Terakhir</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {!data || data.chats.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[var(--v2-text-faint)]">
                    {loading ? 'Memuat percakapan dari GoWA…' : 'Belum ada data percakapan yang ditampilkan.'}
                  </td>
                </tr>
              ) : (
                data.chats.map((chat) => {
                  const rawNum = chat.jid.replace(/@.+$/, '');
                  return (
                    <tr key={chat.jid}>
                      <td className="px-4 py-3 font-medium text-[var(--v2-text-base)]">{chat.name}</td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">{rawNum}</td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--v2-text-muted)]">
                        {chat.lastMessageTime ? tanggalJam(chat.lastMessageTime) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setTargetPhone(rawNum)}
                          className="oc-btn oc-btn-neutral min-h-9 cursor-pointer text-xs"
                        >
                          Balas
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </NextAdminShell>
  );
}
